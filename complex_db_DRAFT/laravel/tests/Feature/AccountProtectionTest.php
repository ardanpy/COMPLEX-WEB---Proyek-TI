<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Dotenv\Dotenv;
use Tests\TestCase;

class AccountProtectionTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        $env = Dotenv::parse(
            file_get_contents(base_path('.env'))
        );

        $url = $env['DB_URL'] ?? '';

        $testDb = getenv('QA_TEST_DATABASE') ?: 'complex_qa_csrf';

        if (!in_array($testDb, [
            'complex_qa_csrf',
            'complex_qa_suspension'
        ], true)) {
            throw new \RuntimeException(
                'Database testing tidak diizinkan.'
            );
        }

        $testUrl = preg_replace(
            '~/complex_qa(?:_csrf)?(?=\?|$)~',
            '/' . $testDb,
            $url,
            1,
            $count
        );

        if ($count !== 1) {
            throw new \RuntimeException(
                'Konfigurasi database testing tidak sesuai.'
            );
        }

        config([
            'database.default' => 'pgsql',
            'database.connections.pgsql.url' => $testUrl,
        ]);

        DB::purge('pgsql');

        $connection = DB::selectOne(
            'SELECT current_database() AS db, current_user AS db_user'
        );

        $this->assertSame($testDb, $connection->db);
        $this->assertSame('complex_app', $connection->db_user);
    }


    private function qaOrigin(): array
    {
        $origin = 'https://qa-csrf.test';
        config(['complex.allowed_origin' => $origin]);

        return ['Origin' => $origin];
    }

    private function qaLogin(
        string $email,
        string $passwordEnv,
        string $role
    ): array {
        $headers = $this->qaOrigin();
        $password = getenv($passwordEnv);

        $this->assertNotEmpty($password);

        $login = $this->postJson('/auth/login', [
            'email' => $email,
            'password' => $password,
            'remember' => false,
        ], $headers);

        $login->assertOk();
        $login->assertJsonPath('ok', true);
        $login->assertJsonPath('role', $role);

        $csrf = $login->json('csrf');
        $this->assertNotEmpty($csrf);

        // Session cookie khusus test harness lokal.
        $cookie = $login->getCookie('sid', false);
        $this->assertNotNull($cookie);

        $this->withCredentials()
             ->withUnencryptedCookie('sid', $cookie->getValue());

        return array_merge($headers, [
            'X-CSRF-Token' => $csrf
        ]);
    }

    public function test_suspended_account_protection(): void
    {
        $headers = $this->qaLogin(
            'admin@complex.test',
            'QA_ADMIN_PASSWORD',
            'admin'
        );

        try {
            $response = $this->getJson('/admin/users', $headers);
            $response->assertOk();

            $suspended = collect($response->json('items'))
                ->firstWhere('email', 'sari@complex.test');

            $this->assertNotNull($suspended);
            if (getenv('QA_TEST_DATABASE') === 'complex_qa_suspension'
                && $suspended['status'] === 'aktif') {

                $id = $suspended['id'];

                $this->postJson(
                    "/admin/users/$id/security-suspend",
                    ['reason' => 'Pengujian final QA Security Suspension'],
                    $headers
                )->assertSuccessful();

                $suspended = collect(
                    $this->getJson('/admin/users', $headers)
                         ->assertOk()->json('items')
                )->firstWhere('email', 'sari@complex.test');

                $this->assertNotNull($suspended);
            }

            $this->assertSame('ditangguhkan', $suspended['status']);
            $this->assertNotEmpty($suspended['security_suspended_at']);

            $id = $suspended['id'];

            $this->postJson(
                "/admin/users/$id/reset-password",
                [],
                $headers
            )->assertStatus(409)
             ->assertJsonPath(
                 'error',
                 'Gunakan prosedur pemulihan keamanan.'
             );

            $this->patchJson(
                "/admin/users/$id/status",
                ['status' => 'aktif'],
                $headers
            )->assertStatus(409)
             ->assertJsonPath(
                 'error',
                 'Gunakan prosedur pemulihan keamanan.'
             );

            $after = collect(
                $this->getJson('/admin/users', $headers)
                     ->assertOk()->json('items')
            )->firstWhere('email', 'sari@complex.test');

            $this->assertNotNull($after);
            $this->assertSame('ditangguhkan', $after['status']);
            $this->assertSame(
                $suspended['security_suspended_at'],
                $after['security_suspended_at']
            );
        } finally {
            $this->postJson('/auth/logout', [], $headers)
                 ->assertSuccessful();
        }
    }

    public function test_security_role_cannot_access_admin(): void
    {
        $headers = $this->qaLogin(
            'satpam@complex.test',
            'QA_SECURITY_PASSWORD',
            'security'
        );

        try {
            $this->getJson('/admin/users', $headers)
                 ->assertForbidden()
                 ->assertJsonPath('error', 'Tidak punya akses.');
        } finally {
            $this->postJson('/auth/logout', [], $headers)
                 ->assertSuccessful();
        }
    }

    public function test_guest_cannot_access_admin(): void
    {
        $this->getJson('/admin/users', $this->qaOrigin())
             ->assertUnauthorized();
    }


    public function test_resident_cannot_access_admin(): void
    {
        $headers = $this->qaLogin(
            'budi@complex.test',
            'CSRF_QA_PASSWORD',
            'warga'
        );

        try {
            $this->getJson('/admin/users', $headers)
                 ->assertForbidden()
                 ->assertJsonPath('error', 'Tidak punya akses.');
        } finally {
            $this->postJson('/auth/logout', [], $headers)
                 ->assertSuccessful();
        }
    }


    public function test_account_management_lifecycle(): void
    {
        if (getenv('QA_TEST_DATABASE') !== 'complex_qa_suspension') {
            $this->markTestSkipped('Memerlukan database QA terisolasi.');
        }

        $this->assertSame(
            'complex_qa_suspension',
            DB::selectOne('SELECT current_database() AS db')->db
        );

        config(['mail.default' => 'array']);

        $block = (int) getenv('QA_BLOCK_ID');
        $this->assertGreaterThan(0, $block);

        $headers = $this->qaLogin(
            'admin@complex.test',
            'QA_ADMIN_PASSWORD',
            'admin'
        );

        $tag = strtolower(bin2hex(random_bytes(3)));

        $house = strtoupper('QA'.$tag.'A');
        $otherHouse = strtoupper('QA'.$tag.'B');

        $payload = [
            'role' => 'warga',
            'email' => "qa-acc-$tag@complex.test",
            'full_name' => 'Warga QA',
            'phone' => '081200000009',
            'block_id' => $block,
            'house_number' => $house,
        ];

        $availability = '/admin/users/house-availability?'
            .http_build_query([
                'block_id' => $block,
                'house_number' => $house,
            ]);

        try {
            // ACC-01: Rumah baru tersedia.
            $this->getJson($availability, $headers)
                ->assertOk()
                ->assertJsonPath('available', true)
                ->assertJsonPath('registered', false);

            // ACC-02: Pendaftaran warga.
            $created = $this->postJson(
                '/admin/users', $payload, $headers
            );

            $created->assertCreated()
                ->assertJsonPath('user.role', 'warga');

            $id = $created->json('user.id');
            $this->assertNotEmpty($id);

            // ACC-03: Rumah sudah ditempati.
            $this->getJson($availability, $headers)
                ->assertOk()
                ->assertJsonPath('available', false)
                ->assertJsonPath('registered', true);

            // ACC-04: Duplikasi rumah.
            $this->postJson('/admin/users', array_merge(
                $payload,
                ['email' => "qa-acc-dup-$tag@complex.test"]
            ), $headers)
                ->assertStatus(409)
                ->assertJsonPath(
                    'error',
                    'Nomor rumah ini sudah digunakan oleh akun warga lain.'
                );

            // ACC-05: Duplikasi email.
            $this->postJson('/admin/users', array_merge(
                $payload,
                ['house_number' => $otherHouse]
            ), $headers)
                ->assertStatus(409)
                ->assertJsonPath('error', 'Email sudah terdaftar.');

            // ACC-06: Nomor HP wajib untuk kedua role.
            foreach (['warga', 'security'] as $role) {
                $this->postJson('/admin/users', array_merge(
                    $payload,
                    [
                        'role' => $role,
                        'email' => "qa-acc-phone-$role-$tag@complex.test",
                        'phone' => '',
                    ]
                ), $headers)->assertStatus(422);
            }

            // ACC-07: Satpam tanpa alamat rumah.
            $guard = $this->postJson('/admin/users', [
                'role' => 'security',
                'email' => "qa-acc-guard-$tag@complex.test",
                'full_name' => 'Satpam QA',
                'phone' => '081300000009',
            ], $headers);

            $guard->assertCreated()
                ->assertJsonPath('user.role', 'security');

            // Pastikan akun warga muncul sebelum diarsipkan.
            $before = collect(
                $this->getJson('/admin/users', $headers)
                    ->assertOk()->json('items')
            );

            $this->assertNotNull(
                $before->firstWhere('id', $id)
            );

            // ACC-08: Pengarsipan akun.
            $this->postJson(
                "/admin/users/$id/archive",
                ['reason' => 'Pengujian otomatis pengarsipan akun QA'],
                $headers
            )->assertOk()->assertJsonPath('ok', true);

            // ACC-09: Akun arsip tidak muncul.
            $after = collect(
                $this->getJson('/admin/users', $headers)
                    ->assertOk()->json('items')
            );

            $this->assertNull(
                $after->firstWhere('id', $id)
            );

            // ACC-10: Rumah dapat digunakan kembali.
            $this->getJson($availability, $headers)
                ->assertOk()
                ->assertJsonPath('available', true)
                ->assertJsonPath('registered', true);

            $this->postJson('/admin/users', array_merge(
                $payload,
                ['email' => "qa-acc-replacement-$tag@complex.test"]
            ), $headers)->assertCreated();

            $this->getJson($availability, $headers)
                ->assertOk()
                ->assertJsonPath('available', false);

        } finally {
            $this->postJson('/auth/logout', [], $headers)
                ->assertSuccessful();
        }
    }

}
