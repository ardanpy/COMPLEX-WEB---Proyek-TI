<?php

namespace App\Http\Controllers;

use App\Support\Db;
use App\Support\Passwords;
use App\Support\Tok;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB as Database;

class AdminController extends Controller
{
    private function me(Request $r): object { return $r->attributes->get('auth'); }
    private function int(Request $r, string $k, int $d, int $min, int $max): int
    {
        $n = filter_var($r->query($k), FILTER_VALIDATE_INT);
        return $n === false ? $d : max($min, min($max, $n));
    }
    private function phone(mixed $p): ?string
    {
        $d = preg_replace('/\D/', '', (string) $p);
        if ($d === '') return null;
        return str_starts_with($d, '0') ? '62'.substr($d, 1) : $d;
    }

    public function announcements(Request $r): array
    {
        return ['items' => Db::as($this->me($r)->id, fn () => Database::select(
            'select id, title, body, category from announcements where deleted_at is null
                order by published_at desc, id desc limit ? offset ?',
            [$this->int($r, 'limit', 25, 1, 100), $this->int($r, 'offset', 0, 0, 100000)]))];
    }

    public function publishAnnouncement(Request $r): JsonResponse
    {
        $fields = $this->announcementFields($r);
        $item = Db::as($this->me($r)->id, fn () => Database::selectOne(
            'insert into announcements (category, title, body, created_by) values (?::announcement_category, ?, ?, app_uid()) returning id',
            $fields));
        return response()->json(['item' => $item], 201);
    }

    public function updateAnnouncement(Request $r, string $id): array
    {
        $fields = $this->announcementFields($r);
        $changed = Db::as($this->me($r)->id, fn () => Database::update(
            'update announcements set category = ?::announcement_category, title = ?, body = ?
                where id = ? and deleted_at is null', [...$fields, $id]));
        abort_unless($changed, 404, 'Pengumuman tidak ditemukan.');
        return ['ok' => true];
    }

    public function withdrawAnnouncement(Request $r, string $id): array
    {
        $changed = Db::as($this->me($r)->id, fn () => Database::update(
            'update announcements set deleted_at = now() where id = ? and deleted_at is null', [$id]));
        abort_unless($changed, 404, 'Pengumuman tidak ditemukan.');
        return ['ok' => true];
    }

    private function announcementFields(Request $r): array
    {
        $data = $r->validate([
            'title' => 'required|string|min:3|max:150', 'body' => 'required|string|max:5000',
            'category' => 'required|in:komplek,pengurus,keamanan,kebersihan',
        ]);
        return [$data['category'], $data['title'], $data['body']];
    }

    public function events(Request $r): array
    {
        return ['items' => Db::as($this->me($r)->id, fn () => Database::select(
            "select id, title, location, description,
                to_char(starts_at at time zone 'Asia/Jakarta', 'YYYY-MM-DD\"T\"HH24:MI') as starts_at,
                to_char(ends_at at time zone 'Asia/Jakarta', 'YYYY-MM-DD\"T\"HH24:MI') as ends_at
                from events where deleted_at is null order by starts_at desc, id desc limit ? offset ?",
            [$this->int($r, 'limit', 25, 1, 100), $this->int($r, 'offset', 0, 0, 100000)]))];
    }

    public function createEvent(Request $r): JsonResponse
    {
        $fields = $this->eventFields($r);
        $item = Db::as($this->me($r)->id, fn () => Database::selectOne(
            'insert into events (title, location, description, starts_at, ends_at, created_by) values (?, ?, ?, ?, ?, app_uid()) returning id',
            $fields));
        return response()->json(['item' => $item], 201);
    }

    public function updateEvent(Request $r, string $id): array
    {
        $fields = $this->eventFields($r);
        $changed = Db::as($this->me($r)->id, fn () => Database::update(
            'update events set title = ?, location = ?, description = ?, starts_at = ?, ends_at = ?
                where id = ? and deleted_at is null', [...$fields, $id]));
        abort_unless($changed, 404, 'Acara tidak ditemukan.');
        return ['ok' => true];
    }

    public function cancelEvent(Request $r, string $id): array
    {
        $changed = Db::as($this->me($r)->id, fn () => Database::update(
            'update events set deleted_at = now() where id = ? and deleted_at is null', [$id]));
        abort_unless($changed, 404, 'Acara tidak ditemukan.');
        return ['ok' => true];
    }

    private function eventFields(Request $r): array
    {
        $data = $r->validate([
            'title' => 'required|string|min:3|max:150', 'location' => 'nullable|string|max:150',
            'description' => 'nullable|string|max:2000', 'starts_at' => 'required|date_format:Y-m-d\TH:i',
            'ends_at' => 'nullable|date_format:Y-m-d\TH:i|after:starts_at',
        ]);
        $jakarta = fn (string $value) => CarbonImmutable::createFromFormat('!Y-m-d\TH:i', $value, 'Asia/Jakarta')->toIso8601String();
        $start = $jakarta($data['starts_at']);
        $end = isset($data['ends_at']) ? $jakarta($data['ends_at']) : null;
        return [$data['title'], $data['location'] ?? null, $data['description'] ?? null, $start, $end];
    }

    public function createBill(Request $r): JsonResponse
    {
        $data = $r->validate([
            'block_id' => 'required|integer|between:1,32767', 'house_number' => 'required|string|regex:~^[0-9A-Za-z/-]{1,10}$~D',
            ...self::BILL_FIELDS,
        ]);
        $item = Db::as($this->me($r)->id, function () use ($data) {
            $unit = Database::selectOne('select id from units where block_id = ? and house_number = upper(?)',
                [$data['block_id'], $data['house_number']]);
            abort_unless($unit, 422, 'Rumah belum terdaftar.');
            return Database::selectOne('insert into dues_bills (unit_id, period, amount_idr, due_date, note)
                values (?, ?, ?, ?, ?) on conflict (unit_id, period) do nothing returning id',
                [$unit->id, $data['period'].'-01', $data['amount'], $data['due_date'], $data['note'] ?? null]);
        });
        abort_unless($item, 409, 'Tagihan untuk rumah dan periode ini sudah ada.');
        return response()->json(['item' => $item], 201);
    }

    private const BILL_FIELDS = [
        'period' => 'required|date_format:Y-m', 'amount' => 'required|integer|between:1,999999999999',
        'due_date' => 'required|date_format:Y-m-d', 'note' => 'nullable|string|max:500',
    ];

    public function createBulkBills(Request $r): JsonResponse
    {
        $data = $r->validate(['block_id' => 'present|nullable|integer|between:1,32767', ...self::BILL_FIELDS]);
        $block = $data['block_id'];
        $counts = Db::as($this->me($r)->id, fn () => Database::selectOne(
            'with target as (
                select id from units where (?::smallint is null or block_id = ?)
            ), created as (
                insert into dues_bills (unit_id, period, amount_idr, due_date, note)
                select id, ?, ?, ?, ? from target order by id
                on conflict (unit_id, period) do nothing returning id
            ) select (select count(*) from target)::int as targeted, (select count(*) from created)::int as created',
            [$block, $block, $data['period'].'-01', $data['amount'], $data['due_date'], $data['note'] ?? null]));
        abort_unless($counts->targeted, 422, 'Belum ada rumah terdaftar dalam pilihan ini.');
        return response()->json([
            'created' => $counts->created, 'skipped' => $counts->targeted - $counts->created,
        ], $counts->created ? 201 : 200);
    }

    public function updateGuards(Request $r): JsonResponse
    {
        $data = $r->validate([
            'user_1' => 'required|uuid|different:user_2', 'user_2' => 'required|uuid',
            'hours' => 'required|integer|between:1,24',
        ]);
        Db::as($this->me($r)->id, function () use ($data) {
            Database::selectOne('select id from security_shift_config where id for update');
            $accounts = Database::select(
                "select id from users where id in (?::uuid, ?::uuid) and role = 'security'
                 and status = 'aktif' and phone is not null order by id for share",
                [$data['user_1'], $data['user_2']]);
            abort_unless(count($accounts) === 2, 422, 'Pilih dua Satpam aktif yang berbeda dan memiliki telepon.');
            // Lepaskan tautan lama agar kedua slot dapat saling ditukar dalam satu transaksi.
            Database::update('update security_guards set user_id = null where user_id is not null');
            foreach ([1, 2] as $slot) {
                $updated = Database::update('update security_guards set user_id = ?::uuid,
                    updated_by = app_uid(), updated_at = now() where slot = ?', [$data["user_$slot"], $slot]);
                abort_unless($updated === 1, 409, 'Slot petugas belum tersedia.');
            }
            Database::update('update security_shift_config set shift_hours = ?, configured = true,
                updated_by = app_uid(), updated_at = now() where id', [$data['hours']]);
        });
        return response()->json(['ok' => true]);
    }

    /**
     * Admin mendaftarkan akun warga/security. Password sementara dibuat server dan ditampilkan SEKALI kepada admin
     * (diberikan lewat jalur lain, bukan email). Akun wajib aktivasi OTP email saat login pertama.
     */
    public function houseAvailability(Request $r): JsonResponse
    {
        $a = $this->me($r);

        $block = filter_var(
            $r->query('block_id'),
            FILTER_VALIDATE_INT,
            ['options' => ['min_range' => 1, 'max_range' => 32767]]
        );

        $number = strtoupper(trim((string) $r->query('house_number')));

        if (!$block || !preg_match('~^[A-Z0-9/-]{1,10}$~D', $number)) {
            return response()->json([
                'error' => 'Blok atau nomor rumah tidak valid.'
            ], 422);
        }

        $row = Db::as($a->id, fn () => Database::selectOne(
            "select
                case when un.id is not null then 1 else 0 end as registered,
                case when exists (
                    select 1 from users u
                    where u.unit_id = un.id and u.role = 'warga'
                      and u.archived_at is null
                ) then 1 else 0 end as occupied
             from blocks b
             left join units un
               on un.block_id = b.id and un.house_number = ?
             where b.id = ?",
            [$number, $block]
        ));

        if (!$row) {
            return response()->json([
                'error' => 'Blok tidak ditemukan.'
            ], 422);
        }

        return response()->json([
            'available' => (int) $row->occupied === 0,
            'registered' => (int) $row->registered === 1,
        ])->header('Cache-Control', 'no-store');
    }

    public function archiveUser(Request $r, string $id): JsonResponse
    {
        $a = $this->me($r);

        if (!\Illuminate\Support\Str::isUuid($id)) {
            return response()->json([
                'error' => 'ID akun tidak valid.'
            ], 422);
        }

        $reason = $r->input('reason');

        if (!is_string($reason) ||
            mb_strlen(trim($reason)) < 10 ||
            mb_strlen(trim($reason)) > 500) {
            return response()->json([
                'error' => 'Alasan penghapusan harus 10 sampai 500 karakter.'
            ], 422);
        }

        try {
            Db::as($a->id, fn () => Database::select(
                'select public.fn_admin_archive_user(?::uuid, ?)',
                [$id, trim($reason)]
            ));
        } catch (QueryException $e) {
            if ($e->getCode() === '42501') {
                return response()->json([
                    'error' => 'Akses ditolak.'
                ], 403);
            }

            if ($e->getCode() === 'P0002') {
                return response()->json([
                    'error' => 'Akun tidak ditemukan.'
                ], 404);
            }

            if ($e->getCode() === 'P4090') {
                return response()->json([
                    'error' => 'Akun tidak dapat dihapus. Periksa status keamanan atau jadwal petugas.'
                ], 409);
            }

            throw $e;
        }

        return response()->json([
            'ok' => true,
            'message' => 'Akun berhasil dihapus.'
        ])->header('Cache-Control', 'no-store');
    }

    public function createUser(Request $r): JsonResponse
    {
        $a = $this->me($r);
        $role = $r->input('role'); $email = mb_strtolower(trim((string) $r->input('email'))); $name = trim((string) $r->input('full_name'));
        if (!in_array($role, ['warga', 'security'], true)) return response()->json(['error' => 'Role harus warga atau security.'], 400);
        if ($email === '' || mb_strlen($name) < 2) return response()->json(['error' => 'Email dan nama wajib diisi.'], 400);
        $phone = $this->phone($r->input('phone'));
        if ($phone !== null && str_starts_with($phone, '0')) {
            $phone = '62'.substr($phone, 1);
        }
        if (!preg_match('/^628[0-9]{8,11}$/D', $phone ?? '')) {
            return response()->json(['error' => 'Nomor HP Indonesia yang valid wajib diisi.'], 422);
        }
        $temp = Passwords::temp(); $hash = Passwords::hash($temp);
        try {
            $row = Db::as($a->id, function () use ($r, $a, $role, $email, $name, $hash, $phone) {
                $unitId = null;
                if ($role === 'warga') {
                    $block = filter_var($r->input('block_id'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 32767]]);
                    $number = strtoupper(trim((string) $r->input('house_number')));
                    if (!$block || !preg_match('~^[A-Z0-9/-]{1,10}$~D', $number)) return null;
                    Database::insert('insert into units (block_id, house_number)
                        select id, ? from blocks where id = ?
                        on conflict (block_id, house_number) do nothing',
                        [$number, $block]);
                    $u = Database::selectOne('select id from units where block_id = ? and house_number = ? for update', [$block, $number]);
                    if (!$u) return null;
                    $unitId = $u->id;

                    $occupied = Database::selectOne(
                        "select id from users
                         where unit_id = ? and role = 'warga'
                           and archived_at is null
                         limit 1",
                        [$unitId]
                    );

                    if ($occupied) {
                        throw new \DomainException('Rumah sudah digunakan.');
                    }
                }
                return Database::selectOne(
                    'insert into users (email, full_name, phone, role, unit_id, password_hash, created_by)
                     values (?, ?, ?, ?::user_role, ?, ?, ?::uuid) returning id, email, full_name, role',
                    [$email, $name, $phone, $role, $unitId, $hash, $a->id]);
            });
        } catch (\DomainException $e) {
            return response()->json([
                'error' => 'Nomor rumah ini sudah digunakan oleh akun warga lain.'
            ], 409);
        } catch (QueryException $e) {
            if ($e->getCode() === '23505') {
                $detail = (string) ($e->errorInfo[2] ?? '');

                if (str_contains($detail, '"users_one_current_resident_per_unit"')) {
                    return response()->json([
                        'error' => 'Nomor rumah ini sudah digunakan oleh akun warga lain.'
                    ], 409);
                }

                if (str_contains($detail, '"users_email_uq"')) {
                    return response()->json([
                        'error' => 'Email sudah terdaftar.'
                    ], 409);
                }

                return response()->json([
                    'error' => 'Data akun sudah digunakan.'
                ], 409);
            }
            if ($e->getCode() === '23514') return response()->json(['error' => 'Data tidak memenuhi aturan (cek email/telepon/nama).'], 400);
            throw $e;
        }
        if (!$row) return response()->json(['error' => 'Blok/nomor rumah tidak ditemukan.'], 400);
        return response()->json(['user' => $row, 'temp_password' => $temp,
            'note' => 'Berikan password sementara lewat jalur lain. Berlaku 7 hari; wajib OTP email saat login pertama.'], 201)
            ->header('Cache-Control', 'no-store');
    }

    public function users(Request $r): JsonResponse
    {
        $a = $this->me($r); $limit = $this->int($r, 'limit', 50, 1, 200); $offset = $this->int($r, 'offset', 0, 0, 100000);
        $role = in_array($r->query('role'), ['admin', 'warga', 'security'], true) ? $r->query('role') : null;
        $rows = Db::as($a->id, fn () => Database::select(
            'select u.id, u.email, u.full_name, u.phone, u.role, u.status, u.activated_at, u.last_login_at, b.name as block, un.house_number,
                    sec.failed_login_count,
                    sec.locked_until,
                    sec.lockout_level,
                    sec.security_review_required_at,
                    sec.security_suspended_at
               from users u left join units un on un.id = u.unit_id left join blocks b on b.id = un.block_id
               left join lateral
                   public.fn_admin_account_security(u.id) sec
                   on true
              where u.archived_at is null
                and (?::user_role is null or u.role = ?::user_role) order by u.created_at desc limit ? offset ?', [$role, $role, $limit, $offset]));
        return response()->json(['items' => $rows]);
    }

    public function resetPassword(Request $r, string $id): JsonResponse
    {
        if (!Tok::isUuid($id)) return response()->json(['error' => 'ID tidak valid.'], 400);
        $a = $this->me($r); $temp = Passwords::temp(); $hash = Passwords::hash($temp);
        try {
            Db::as($a->id, fn () => Database::select('select fn_admin_reset_password(?::uuid, ?)', [$id, $hash]));
        } catch (QueryException $e) {
            if ($e->getCode() === 'P4090') {
                return response()->json([
                    'error' => 'Gunakan prosedur pemulihan keamanan.'
                ], 409);
            }
            if ($e->getCode() === '42501') return response()->json(['error' => 'Hanya admin.'], 403);
            if (stripos($e->getMessage(), 'tidak ditemukan') !== false) return response()->json(['error' => 'Akun tidak ditemukan.'], 404);
            throw $e;
        }
        return response()->json(['temp_password' => $temp, 'note' => 'Berikan lewat jalur lain (bukan email). Akun kembali ke status belum aktif dan wajib OTP.'])
            ->header('Cache-Control', 'no-store');
    }

    public function securitySuspend(Request $r, string $id): JsonResponse
    {
        $reason = $r->input('reason');

        if (!Tok::isUuid($id) || !is_string($reason)
            || mb_strlen(trim($reason)) < 10
            || mb_strlen(trim($reason)) > 500) {
            return response()->json([
                'error' => 'Data penangguhan tidak valid.'
            ], 422);
        }

        $a = $this->me($r);

        try {
            Db::as($a->id, fn () => Database::select(
                'select fn_admin_security_suspend(?::uuid, ?)',
                [$id, trim($reason)]
            ));
        } catch (QueryException $e) {
            if ($e->getCode() === '42501') {
                return response()->json([
                    'error' => 'Tidak punya akses.'
                ], 403);
            }

            if ($e->getCode() === 'P0001') {
                return response()->json([
                    'error' => 'Akun tidak memenuhi syarat penangguhan.'
                ], 409);
            }

            throw $e;
        }

        return response()->json([
            'ok' => true,
            'message' => 'Akun berhasil ditangguhkan.'
        ]);
    }

    public function securityRecover(Request $r, string $id): JsonResponse
    {
        $reason = $r->input('reason');

        if (!Tok::isUuid($id) || !is_string($reason)
            || mb_strlen(trim($reason)) < 10
            || mb_strlen(trim($reason)) > 500
            || $r->input('identity_verified') !== true) {
            return response()->json([
                'error' => 'Verifikasi pemulihan belum lengkap.'
            ], 422);
        }

        $a = $this->me($r);
        $temp = Passwords::temp();
        $hash = Passwords::hash($temp);

        try {
            Db::as($a->id, fn () => Database::select(
                'select fn_admin_security_recover(?::uuid, ?, ?)',
                [$id, $hash, trim($reason)]
            ));
        } catch (QueryException $e) {
            if ($e->getCode() === '42501') {
                return response()->json([
                    'error' => 'Tidak punya akses.'
                ], 403);
            }

            if ($e->getCode() === 'P0001') {
                return response()->json([
                    'error' => 'Akun tidak memenuhi syarat pemulihan.'
                ], 409);
            }

            throw $e;
        }

        return response()->json([
            'ok' => true,
            'temp_password' => $temp,
            'note' => 'Pengguna wajib melakukan aktivasi ulang melalui OTP.'
        ])->header('Cache-Control', 'no-store');
    }

    public function setStatus(Request $r, string $id): JsonResponse
    {
        $st = $r->input('status');

        if (!Tok::isUuid($id) ||
            !in_array($st, ['aktif', 'nonaktif', 'ditangguhkan'], true)) {
            return response()->json(['error' => 'Data tidak valid.'], 400);
        }

        $a = $this->me($r);

        try {
            $result = Db::as($a->id, fn () => Database::selectOne(
                'select case when public.fn_admin_set_user_status(?::uuid, ?::user_status)
                 then 1 else 0 end as changed',
                [$id, $st]
            ));
        } catch (QueryException $e) {
            if ($e->getCode() === 'P4090') {
                return response()->json([
                    'error' => 'Gunakan prosedur pemulihan keamanan.'
                ], 409);
            }

            if ($e->getCode() === '42501') {
                return response()->json(['error' => 'Hanya admin.'], 403);
            }

            throw $e;
        }

        return (int) $result->changed === 1
            ? response()->json(['ok' => true])
            : response()->json(['error' => 'Akun tidak ditemukan.'], 404);
    }

    /** Rekap absen seluruh security. */
    public function attendance(Request $r): JsonResponse
    {
        $uid = $r->query('user_id'); $from = $r->query('from'); $to = $r->query('to');
        $okDate = fn ($d) => $d === null || preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $d);
        if (($uid !== null && !Tok::isUuid((string) $uid)) || !$okDate($from) || !$okDate($to)) {
            return response()->json(['error' => 'Parameter tidak valid (tanggal YYYY-MM-DD).'], 400);
        }
        $a = $this->me($r); $limit = $this->int($r, 'limit', 50, 1, 200); $offset = $this->int($r, 'offset', 0, 0, 100000);
        $rows = Db::as($a->id, fn () => Database::select(
            'select id, user_id, full_name, check_in_at, check_in_photo_key, check_out_at, check_out_photo_key, note, on_duty, duration_minutes
               from v_security_attendance
              where (?::uuid is null or user_id = ?::uuid) and (?::date is null or check_in_at >= ?::date) and (?::date is null or check_in_at < ?::date + 1)
              order by check_in_at desc limit ? offset ?', [$uid, $uid, $from, $from, $to, $to, $limit, $offset]));
        return response()->json(['items' => $rows]);
    }

    /** Log perubahan status laporan (siapa, dari-ke, catatan) — admin. */
    public function reportLog(Request $r): JsonResponse
    {
        $a = $this->me($r); $limit = $this->int($r, 'limit', 50, 1, 200); $offset = $this->int($r, 'offset', 0, 0, 100000);
        $rid = $r->query('report_id');
        if ($rid !== null && !Tok::isUuid((string) $rid)) return response()->json(['error' => 'report_id tidak valid.'], 400);
        $rows = Db::as($a->id, fn () => Database::select(
            'select id, report_id, title, category, from_status, to_status, actor_name, actor_role, note, changed_at
               from v_report_status_log where (?::uuid is null or report_id = ?::uuid) order by changed_at desc limit ? offset ?',
            [$rid, $rid, $limit, $offset]));
        return response()->json(['items' => $rows]);
    }
}
