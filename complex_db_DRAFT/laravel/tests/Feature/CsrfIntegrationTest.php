<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Dotenv\Dotenv;
use Tests\TestCase;

class CsrfIntegrationTest extends TestCase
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

    public function test_isolated_database_connection(): void
    {
        $this->assertSame(
            'pgsql',
            DB::connection()->getDriverName()
        );

        $this->assertSame(
            'complex_qa_csrf',
            DB::connection()->getDatabaseName()
        );
    }

    public function test_csrf_protection_with_real_database(): void
    {
        $origin = 'https://qa-csrf.test';

        config(['complex.allowed_origin' => $origin]);

        $headers = ['Origin' => $origin];

        $password = getenv('CSRF_QA_PASSWORD');

        $this->assertNotEmpty($password);

        $login = $this->postJson('/auth/login', [
            'email' => 'budi@complex.test',
            'password' => $password,
            'remember' => false,
        ], $headers);

        $login->assertOk();
        $login->assertJsonPath('ok', true);

        $csrf = $login->json('csrf');

        $this->assertNotEmpty($csrf);

        $sid = null;

        foreach ($login->baseResponse->headers->getCookies() as $cookie) {
            if ($cookie->getName() === 'sid') {
                $sid = $cookie->getValue();
            }
        }

        $this->assertNotEmpty($sid);

        $this->withCredentials()
             ->withUnencryptedCookie('sid', $sid);

        $sessionHash = \App\Support\Tok::sha256Hex($sid);

        $sessionState = function () use ($sessionHash) {
            return DB::selectOne(
                "SELECT revoked_at, revoked_reason
                 FROM sessions
                 WHERE token_hash = decode(?, 'hex')",
                [$sessionHash]
            );
        };

        $this->assertNotNull($sessionState());
        $this->assertNull($sessionState()->revoked_at);

        // Missing CSRF token
        $this->postJson('/auth/logout', [], $headers)
             ->assertForbidden()
             ->assertJsonPath('error', 'Token CSRF tidak valid.');

        $this->assertNull($sessionState()->revoked_at);

        // Invalid CSRF token
        $this->postJson('/auth/logout', [], array_merge(
            $headers,
            ['X-CSRF-Token' => 'invalid-test-token']
        ))->assertForbidden()
          ->assertJsonPath('error', 'Token CSRF tidak valid.');

        $this->assertNull($sessionState()->revoked_at);

        // Valid CSRF token
        $this->postJson('/auth/logout', [], array_merge(
            $headers,
            ['X-CSRF-Token' => $csrf]
        ))->assertSuccessful();

        $this->assertNotNull($sessionState()->revoked_at);
        $this->assertSame('logout', $sessionState()->revoked_reason);
    }

}
