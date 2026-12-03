<?php

namespace App\Http\Controllers;

use App\Support\Db;
use App\Support\NotificationFeed;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB as Database;

class HomeController extends Controller
{
    /** Beranda sesuai role (role dari DB). Nama fungsi dari whitelist, bukan input. */
    public function index(Request $r)
    {
        $a = $r->attributes->get('auth');
        $fn = $a->role === 'security' ? 'fn_home_security' : 'fn_home';
        $home = Db::as($a->id, function () use ($fn) {
            $json = Database::selectOne("select $fn() as h")->h;
            if ($json === null) return null;
            $data = json_decode($json, true, flags: JSON_THROW_ON_ERROR);
            $bodies = Database::table('announcements')->whereNull('deleted_at')
                ->whereIn('id', array_column($data['announcements'], 'id'))->pluck('body', 'id');
            foreach ($data['announcements'] as &$announcement) {
                $announcement['body'] = $bodies[$announcement['id']] ?? $announcement['excerpt'];
            }
            $data['stats']['unread_notifications'] = NotificationFeed::unreadCount();
            return $data;
        });
        if ($home === null) return response()->json(['error' => 'Akun tidak aktif.'], 403);
        return response()->json($home);
    }
}
