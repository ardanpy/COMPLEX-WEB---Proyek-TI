<?php

namespace Tests\Feature;

use App\Http\Middleware\OriginCheck;
use Illuminate\Http\Request;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class OriginCheckTest extends TestCase
{
    public static function originCases(): array
    {
        $valid = 'https://complex.test';

        return [
            'valid origin' =>
                ['POST', $valid, $valid, 204],

            'different origin' =>
                ['POST', $valid, 'https://other.test', 403],

            'missing origin' =>
                ['POST', $valid, null, 403],

            'empty configuration' =>
                ['POST', '', $valid, 403],

            'null configuration' =>
                ['POST', null, null, 403],

            'localhost not implicitly trusted' =>
                ['POST', $valid, 'http://localhost:8001', 403],

            'valid patch' =>
                ['PATCH', $valid, $valid, 204],

            'invalid delete' =>
                ['DELETE', $valid, 'https://other.test', 403],

            'get request' =>
                ['GET', $valid, null, 204],

            'head request' =>
                ['HEAD', $valid, null, 204],

            'options request' =>
                ['OPTIONS', $valid, null, 204],
        ];
    }

    #[DataProvider('originCases')]
    public function test_origin_validation(
        string $method,
        ?string $allowed,
        ?string $origin,
        int $expected
    ): void {
        config(['complex.allowed_origin' => $allowed]);

        $server = $origin === null
            ? []
            : ['HTTP_ORIGIN' => $origin];

        $request = Request::create(
            '/',
            $method,
            [],
            [],
            [],
            $server
        );

        $reached = false;

        $response = (new OriginCheck())->handle(
            $request,
            function () use (&$reached) {
                $reached = true;
                return response()->noContent();
            }
        );

        $this->assertSame(
            $expected,
            $response->getStatusCode()
        );

        $this->assertSame(
            $expected === 204,
            $reached
        );
    }
}
