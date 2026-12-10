<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class OriginCheck
{
    public function handle(Request $request, Closure $next)
    {
        if (in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'], true)) {
            return $next($request);
        }

        $allowed = config('complex.allowed_origin');
        $origin = $request->headers->get('Origin');

        if (!is_string($allowed)
            || trim($allowed) === ''
            || $origin !== $allowed) {
            return response()->json([
                'error' => 'Origin tidak diizinkan.'
            ], 403);
        }

        return $next($request);
    }
}
