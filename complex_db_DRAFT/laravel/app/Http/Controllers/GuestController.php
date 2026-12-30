<?php

namespace App\Http\Controllers;

use App\Support\Db;
use App\Support\Tok;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB as Database;

/** Tamu BUKAN akun: sesi anonim (cookie guest_sid, maksimal 24 jam). Tombol "Masuk sebagai tamu" di halaman login. */
class GuestController extends Controller
{
    private const MSG = [
        'limit' => 'Terlalu banyak percobaan. Coba lagi nanti.', 'no_session' => 'Sesi tamu berakhir. Mulai lagi dari halaman login.',
        'active_exists' => 'Anda masih memiliki laporan tamu yang aktif.', 'invalid' => 'Data tidak valid.', 'not_found' => 'Laporan tidak ditemukan.',
    ];

    private function clean(mixed $v, int $max): string { return is_string($v) ? mb_substr(trim($v), 0, $max) : ''; }
    private function ghash(Request $r): ?string { $c = $r->cookie('guest_sid'); return is_string($c) && $c !== '' ? Tok::sha256Hex($c) : null; }
    private function err(string $k, int $code): JsonResponse { return response()->json(['error' => self::MSG[$k] ?? self::MSG['invalid']], $code); }

    public function start(Request $r): JsonResponse
    {
        $token = Tok::random(32);
        $st = Db::tx(fn () => Database::selectOne("select fn_guest_session_start(decode(?, 'hex'), ?::inet, ?) as st",
            [Tok::sha256Hex($token), $r->ip(), $r->userAgent()])->st);
        if ($st !== 'ok') return $this->err($st, $st === 'limit' ? 429 : 400);
        return response()->json(['ok' => true])->withCookie(
            cookie('guest_sid', $token, 24 * 60, '/', null, (bool) config('complex.cookie_secure'), true, false, 'strict'));
    }

    public function home(Request $r)
    {
        $h = $this->ghash($r);
        $json = $h ? Db::tx(fn () => Database::selectOne("select fn_guest_home(decode(?, 'hex')) as h", [$h])->h) : null;
        if (!$json) return $this->err('no_session', 401);
        return response($json, 200, ['Content-Type' => 'application/json']);
    }

    public function report(Request $r): JsonResponse
    {
        $h = $this->ghash($r);
        if (!$h) return $this->err('no_session', 401);
        $name = $this->clean($r->input('name'), 100); $address = $this->clean($r->input('address'), 200); $purpose = $this->clean($r->input('purpose'), 300);
        $house = $this->clean($r->input('house'), 10); $blockId = filter_var($r->input('block_id'), FILTER_VALIDATE_INT);
        if (!$r->filled('host_name') || $name === '' || $address === '' || $purpose === '' || $house === '' || $blockId === false || $blockId < 1 || $blockId > 32767) {
            return response()->json(['error' => 'Lengkapi nama, alamat, blok/rumah tujuan, nama warga, dan keperluan.'], 400);
        }
        $start = null;
        if ($r->filled('visit_start')) { try { $start = (new \DateTimeImmutable((string) $r->input('visit_start')))->format(DATE_ATOM); } catch (\Throwable) {} }
        $row = Db::tx(function () use ($r, $h, $name, $address, $blockId, $house, $purpose, $start) {
            // Serialize report creation across tabs sharing this guest session.
            Database::select('select pg_advisory_xact_lock(hashtextextended(?::text, 15290))', [$h]);
            return Database::selectOne(
                "select * from fn_guest_report_create(decode(?, 'hex'), ?, ?, ?::smallint, ?, ?, ?, ?, ?, ?::timestamptz, ?::inet)",
                [$h, $name, $address, $blockId, $house, $this->clean($r->input('host_name'), 100), $purpose,
                 preg_replace('/\D/', '', $this->clean($r->input('phone'), 20)), $this->clean($r->input('plate'), 12), $start, $r->ip()]);
        });
        if ($row->result !== 'ok') return $this->err($row->result, $row->result === 'limit' ? 429 : ($row->result === 'no_session' ? 401 : 400));
        return response()->json(['ok' => true, 'id' => $row->visit_id]);
    }

    public function end(Request $r, string $id): JsonResponse
    {
        $h = $this->ghash($r); $status = $r->input('status');
        if (!$h) return $this->err('no_session', 401);
        if (!Tok::isUuid($id) || $status !== 'dibatalkan') return $this->err('invalid', 400);
        $st = Db::tx(fn () => Database::selectOne("select fn_guest_report_end(decode(?, 'hex'), ?::uuid, ?::visit_status) as st", [$h, $id, $status])->st);
        if ($st !== 'ok') return $this->err($st, $st === 'not_found' ? 404 : 400);
        return response()->json(['ok' => true]);
    }

    public function ledger(Request $r): array
    {
        $a = $r->attributes->get('auth');
        $security = $a->role === 'security';
        $data = $r->validate([
            'filter' => 'nullable|in:aktif,menunggu_verifikasi,selesai,ditolak,dibatalkan,kedaluwarsa',
            'offset' => 'nullable|integer|min:0|max:1000000',
            'date' => 'nullable|date_format:Y-m-d',
        ]);
        $day = $data['date'] ?? null;
        $filter = $data['filter'] ?? null;
        return Db::as($a->id, function () use ($security, $filter, $day, $data) {
            $fields = $security ? ', g.visitor_address, g.visitor_phone, g.vehicle_plate' : '';
            $state = "case when g.status in ('aktif','menunggu_verifikasi') and g.valid_until<=now()
                        then 'kedaluwarsa' else g.status::text end";
            return [
                'blocks' => $security ? Database::select('select id,name from blocks order by name') : [],
                'counts' => Database::selectOne("select count(*) filter(where status='menunggu_verifikasi' and valid_until>now()) as pending,
                  count(*) filter(where status='aktif' and valid_until>now()) as active,
                  count(*) filter(where status='selesai' and (ended_at at time zone 'Asia/Jakarta')::date =
                    (now() at time zone 'Asia/Jakarta')::date) as done from guest_visits"),
                'items' => Database::select("select g.id, g.visitor_name, g.host_name, b.name as block, g.host_house,
                  g.purpose, g.created_at, g.reviewed_at, g.ended_at, g.rejection_reason,
                  g.guest_session_id is null as manual, u.full_name as reviewer, c.full_name as closer,
                  $state as state $fields
                  from guest_visits g join blocks b on b.id=g.host_block_id
                  left join users u on u.id=g.reviewed_by left join users c on c.id=g.closed_by
                  where (?::text is null or ($state)=?) and (?::date is null or
                  (g.created_at at time zone 'Asia/Jakarta')::date=?::date)
                  order by (($state)='menunggu_verifikasi') desc,g.created_at desc,g.id limit 21 offset ?",
                  [$filter, $filter, $day, $day, $data['offset'] ?? 0]),
            ];
        });
    }

    public function manual(Request $r): JsonResponse
    {
        $v = $r->validate([
            'name'=>'required|string|min:2|max:100', 'address'=>'required|string|min:3|max:200',
            'phone'=>'nullable|regex:/^[0-9]{8,15}$/D', 'plate'=>'nullable|regex:/^[a-zA-Z0-9 ]{3,12}$/D',
            'block_id'=>'required|integer|between:1,32767', 'house'=>'required|regex:~^[A-Za-z0-9/-]{1,10}$~D',
            'host_name'=>'required|string|min:2|max:100', 'purpose'=>'required|string|min:3|max:300',
        ]);
        try {
            $id = Db::as($r->attributes->get('auth')->id, fn () => Database::scalar(
                'select gate_manual(?,?,?,?,?::smallint,?,?,?)',
                [$v['name'],$v['address'],$v['phone'] ?? null,$v['plate'] ?? null,$v['block_id'],$v['house'],$v['host_name'],$v['purpose']]));
        } catch (\Illuminate\Database\QueryException $e) {
            if (!in_array((string)$e->getCode(), ['23503','23514','P0001'], true)) throw $e;
            return response()->json(['error'=>'Periksa kembali isian dan alamat tujuan.'], 422);
        }
        return response()->json(['ok'=>true,'id'=>$id], 201);
    }

    public function review(Request $r, string $id): JsonResponse
    {
        $v = $r->validate(['status'=>'required|in:aktif,ditolak,selesai',
            'checked'=>'required_if:status,aktif|boolean', 'reason'=>'required_if:status,ditolak|nullable|string|min:3|max:300']);
        $result = Db::as($r->attributes->get('auth')->id, fn () => Database::scalar(
            'select gate_action(?::uuid,?,?,?::boolean)', [$id,$v['status'],$v['reason'] ?? null,$r->boolean('checked') ? 'true':'false']));
        if ($result === 'ok') return response()->json(['ok'=>true]);
        return response()->json(['error'=>match ($result) {
            'mismatch'=>'Nama lengkap dan alamat tujuan belum cocok dengan satu akun warga aktif. Periksa ulang atau tolak pengajuan.',
            'conflict'=>'Status sudah berubah atau pengajuan kedaluwarsa. Muat ulang daftar.',
            default=>'Periksa identitas atau lengkapi alasan penolakan.',
        }], $result === 'conflict' ? 409 : 422);
    }

    public function arrival(Request $r, string $id): array
    {
        $visit = Db::as($r->attributes->get('auth')->id, fn () => Database::selectOne(
            "select visitor_name,purpose,reviewed_at,ended_at,
             case when status='aktif' and valid_until<=now() then 'kedaluwarsa' else status::text end as state
             from guest_visits where id=?::uuid and host_user_id=app_uid()
             and host_unit_id=(select unit_id from users where id=app_uid()) and status in ('aktif','selesai')", [$id]));
        abort_unless($visit, 404);
        return ['visit'=>$visit];
    }
}
