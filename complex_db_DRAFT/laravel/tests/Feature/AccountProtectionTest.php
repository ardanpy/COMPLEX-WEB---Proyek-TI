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

        $testUrl = preg_replace(
            '~/complex_qa(?:_csrf)?(?=\?|$)~',
            '/complex_qa_csrf',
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

        $this->assertSame('complex_qa_csrf', $connection->db);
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

}
