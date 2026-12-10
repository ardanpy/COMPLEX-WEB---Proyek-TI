<?php

namespace Tests\Feature;

use App\Http\Middleware\SessionAuth;
use App\Support\Tok;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class SessionCsrfTest extends TestCase
{
    public static function csrfCases(): array
    {
        return [
            'valid token' => ['test-csrf-valid', true, 200],
            'missing token' => [null, false, 403],
            'invalid token' => ['test-csrf-invalid', false, 403],
        ];
    }

    #[DataProvider('csrfCases')]
    public function test_csrf_validation(
        ?string $csrf,
        bool $valid,
        int $expectedStatus
    ): void {
        $sid = 'dummy-test-session';

        DB::shouldReceive('selectOne')
            ->once()
            ->with(
                "select * from fn_session_user(decode(?, 'hex'))",
                [Tok::sha256Hex($sid)]
            )
            ->andReturn((object) [
                'user_id' => 'test-user',
                'role' => 'security',
                'full_name' => 'QA Test User',
                'unit_id' => null,
            ]);

        if ($csrf !== null) {
            DB::shouldReceive('selectOne')
                ->once()
                ->with(
                    "select (csrf_hash is not null and csrf_hash = decode(?, 'hex')) as ok from sessions where token_hash = decode(?, 'hex')",
                    [Tok::sha256Hex($csrf), Tok::sha256Hex($sid)]
                )
                ->andReturn((object) ['ok' => $valid]);
        }

        $request = Request::create(
            '/auth/logout',
            'POST',
            [],
            ['sid' => $sid]
        );

        if ($csrf !== null) {
            $request->headers->set('X-CSRF-Token', $csrf);
        }

        $controllerReached = false;

        $response = (new SessionAuth())->handle(
            $request,
            function () use (&$controllerReached) {
                $controllerReached = true;

                return response()->json(['ok' => true]);
            }
        );

        $this->assertSame(
            $expectedStatus,
            $response->getStatusCode()
        );

        $this->assertSame($valid, $controllerReached);

        if (!$valid) {
            $this->assertSame(
                'Token CSRF tidak valid.',
                $response->getData(true)['error']
            );
        }
    }
}