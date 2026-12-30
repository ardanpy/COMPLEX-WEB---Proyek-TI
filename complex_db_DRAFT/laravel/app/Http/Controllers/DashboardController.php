<?php

namespace App\Http\Controllers;

use App\Support\Db;
use App\Support\NotificationFeed;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB as Database;

class DashboardController extends Controller
{
    private const REPORT = "
        select r.id, initcap(r.category::text) as category, r.title, r.description,
            r.location_text as location, b.name as block, r.incident_date as date,
            replace(initcap(r.recipient::text), '_', ' ') as recipient,
            initcap(r.status::text) as status, r.created_at, r.resolved_at,
            case when app_is_admin() then r.admin_note end as admin_note,
            coalesce(m.full_name, 'Warga') as reporter, r.reporter_id = app_uid() as mine,
            case when app_is_admin() then h.full_name end as handled_by
        from reports r left join blocks b on b.id = r.block_id
        left join v_community_members m on m.id = r.reporter_id
        left join v_community_members h on h.id = r.handled_by";

    private const FACILITY = "
        select f.id, f.code, f.facility as service, 'Peminjaman ' || initcap(f.facility::text) as title,
            f.applicant_name as applicant, f.applicant_phone as phone, f.address_text as address,
            f.use_date as date, to_char(f.start_time, 'HH24:MI') as \"startTime\",
            coalesce(to_char(f.end_time, 'HH24:MI'), '') as \"endTime\", f.purpose,
            f.pickup_location as pickup, f.destination, f.patient_count, f.participant_count, f.notes,
            initcap(replace(f.status::text, '_', ' ')) as status, f.status as status_raw,
            f.decision_note, f.decided_at, f.requester_id = app_uid() as mine, f.created_at as \"createdAt\"
        from facility_requests f";

    private const SIGAP = "
        select s.id, initcap(replace(s.status::text, '_', ' ')) as status, s.status as status_raw, s.message,
            s.contact_name, s.contact_phone, s.created_at, s.acknowledged_at, s.dispatched_at, s.resolved_at,
            s.resolution_note, b.name as block, un.house_number, s.user_id = app_uid() as mine,
            case s.status when 'terkirim' then 2 when 'diterima' then 3 when 'menuju_lokasi' then 4
                when 'selesai' then 5 else 1 end as step
        from sigap_alerts s left join units un on un.id = s.unit_id left join blocks b on b.id = un.block_id";

    private function asUser(Request $request, callable $query): mixed
    {
        return Db::as($request->attributes->get('auth')->id, $query);
    }

    private function changed(?object $row, string $key): JsonResponse
    {
        abort_unless($row, 404, 'Data tidak ditemukan atau tidak dapat diubah.');

        return response()->json(['ok' => true, $key => $row]);
    }

    public function blocks(Request $request): array
    {
        return ['blocks' => $this->asUser($request, fn () => Database::select('select id, name from blocks order by name'))];
    }

    public function reports(Request $request): array
    {
        $filters = $request->validate([
            'scope' => 'nullable|in:all,mine',
            'category' => 'nullable|in:kebersihan,fasilitas,keamanan,lainnya',
        ]);
        $category = $filters['category'] ?? null;
        $mine = ($filters['scope'] ?? 'all') === 'mine' ? 'true' : 'false';

        return ['reports' => $this->asUser($request, fn () => Database::select(self::REPORT."
            where (not ?::boolean or r.reporter_id = app_uid())
              and (?::report_category is null or r.category = ?::report_category)
            order by r.created_at desc limit 200", [$mine, $category, $category]))];
    }

    public function report(Request $request, string $id): array
    {
        return $this->asUser($request, function () use ($request, $id) {
            $report = Database::selectOne(self::REPORT.' where r.id = ?', [$id]);
            abort_unless($report, 404, 'Laporan tidak ditemukan.');
            $role = $request->attributes->get('auth')->role;
            $history = $role === 'admin'
                ? Database::select("select h.changed_at as at, h.from_status as \"from\", h.to_status as \"to\",
                    h.note, m.full_name as by from report_status_history h
                    left join v_community_members m on m.id = h.changed_by
                    where h.report_id = ? order by h.changed_at, h.id", [$id])
                : array_map(fn (array $event) => ['at' => $event['at'], 'from' => $event['from_status'], 'to' => $event['to_status']],
                    json_decode(Database::scalar('select fn_my_report_progress(?)', [$id]), true));
            return compact('report', 'history');
        });
    }

    public function createReport(Request $request): JsonResponse
    {
        $data = $request->validate([
            'category' => 'required|in:kebersihan,fasilitas,keamanan,lainnya',
            'title' => 'required|string|min:3|max:100',
            'description' => 'required|string|max:1200',
            'location' => 'required|string|max:120',
            'date' => 'nullable|date_format:Y-m-d',
            'block_id' => 'nullable|integer|min:1|max:32767',
            'recipient' => 'nullable|in:penanggung_jawab_kebersihan,pengurus_rt',
        ]);
        abort_if(isset($data['recipient']) && $data['category'] !== 'kebersihan', 422, 'Tujuan hanya untuk laporan kebersihan.');

        try {
            $report = $this->asUser($request, function () use ($data) {
                $id = Database::scalar('insert into reports (reporter_id, category, title, description, location_text, block_id, incident_date, recipient)
                    values (app_uid(), ?, ?, ?, ?, ?, coalesce(?::date, current_date), ?) returning id', [
                    $data['category'], $data['title'], $data['description'], $data['location'],
                    $data['block_id'] ?? null, $data['date'] ?? null, $data['recipient'] ?? null,
                ]);
                return Database::selectOne(self::REPORT.' where r.id = ?', [$id]);
            });
        } catch (QueryException $error) {
            abort_if($error->getCode() === '23503', 422, 'Blok tidak ditemukan.');
            throw $error;
        }

        return response()->json(['ok' => true, 'report' => $report], 201);
    }

    public function updateReport(Request $request, string $id): JsonResponse
    {
        $data = $request->validate(['status' => 'required|in:dikirim,diproses,selesai,ditolak', 'note' => 'nullable|string|max:1000']);
        $row = $this->asUser($request, function () use ($data, $id) {
            Database::update('update reports set status = ?, handled_by = app_uid(), admin_note = coalesce(?, admin_note) where id = ?',
                [$data['status'], $data['note'] ?? null, $id]);
            return Database::selectOne(self::REPORT.' where r.id = ?', [$id]);
        });

        return $this->changed($row, 'report');
    }

    private function scheduleRows(?string $id = null): array
    {
        return Database::select("select c.id, c.weekday, (array['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'])[c.weekday] as day,
            c.area, b.name as block, to_char(c.start_time, 'HH24:MI') as start, to_char(c.end_time, 'HH24:MI') as end,
            c.note, c.is_active as active from cleaning_schedule c left join blocks b on b.id = c.block_id
            where ((?::smallint is null and c.is_active) or c.id = ?::smallint) order by c.weekday, c.start_time", [$id, $id]);
    }

    public function schedule(Request $request): array
    {
        return ['schedule' => $this->asUser($request, fn () => $this->scheduleRows())];
    }

    public function updateSchedule(Request $request, string $id): JsonResponse
    {
        abort_if((int) $id < 1 || (int) $id > 32767, 404);
        $data = $request->validate(['weekday' => 'required|integer|between:1,7', 'area' => 'required|string|min:2|max:80',
            'start' => 'required|date_format:H:i', 'end' => 'required|date_format:H:i|after:start', 'note' => 'nullable|string|max:200']);
        try {
            $row = $this->asUser($request, function () use ($data, $id) {
                Database::update('update cleaning_schedule set weekday = ?, area = ?, start_time = ?, end_time = ?, note = ?, updated_by = app_uid() where id = ?',
                    [$data['weekday'], $data['area'], $data['start'], $data['end'], $data['note'] ?? null, $id]);
                return $this->scheduleRows($id)[0] ?? null;
            });
        } catch (QueryException $error) {
            abort_if($error->getCode() === '23505', 409, 'Hari dan area tersebut sudah ada di jadwal.');
            throw $error;
        }

        return $this->changed($row, 'item');
    }

    public function facilities(Request $request): array
    {
        $scope = $request->query('scope') === 'all' ? 'true' : 'false';
        return ['requests' => $this->asUser($request, fn () => Database::select(self::FACILITY.
            ' where (?::boolean or f.requester_id = app_uid()) order by f.created_at desc limit 100', [$scope]))];
    }

    public function createFacility(Request $request): JsonResponse
    {
        $ambulance = $request->input('facility') === 'ambulans';
        $max = $request->input('facility') === 'mushola' ? 200 : 300;
        $data = $request->validate([
            'facility' => 'required|in:ambulans,lapangan,mushola', 'applicant_name' => 'required|string|min:2|max:100',
            'applicant_phone' => 'required|regex:/^[0-9+ ()-]{8,23}$/', 'address_text' => 'required|string|max:100',
            'use_date' => 'required|date_format:Y-m-d', 'start_time' => 'required|date_format:H:i',
            'purpose' => 'required|string|max:80', 'notes' => 'nullable|string|max:500',
            'pickup_location' => $ambulance ? 'required|string|max:200' : 'prohibited',
            'destination' => $ambulance ? 'required|string|max:200' : 'prohibited',
            'patient_count' => $ambulance ? 'required|integer|between:1,5' : 'prohibited',
            'end_time' => $ambulance ? 'prohibited' : 'required|date_format:H:i|after:start_time',
            'participant_count' => $ambulance ? 'prohibited' : "required|integer|between:1,$max",
        ]);
        $phone = preg_replace('/\D/', '', $data['applicant_phone']);
        abort_unless(strlen($phone) >= 8 && strlen($phone) <= 15, 422, 'Nomor HP harus 8 sampai 15 digit.');
        $row = $this->asUser($request, function () use ($data, $phone) {
            $id = Database::scalar('insert into facility_requests
                (requester_id, facility, applicant_name, applicant_phone, address_text, use_date, start_time, end_time, purpose,
                 pickup_location, destination, patient_count, participant_count, notes)
                values (app_uid(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) returning id', [
                $data['facility'], $data['applicant_name'], $phone, $data['address_text'], $data['use_date'],
                $data['start_time'], $data['end_time'] ?? null, $data['purpose'], $data['pickup_location'] ?? null,
                $data['destination'] ?? null, $data['patient_count'] ?? null, $data['participant_count'] ?? null, $data['notes'] ?? null,
            ]);
            return Database::selectOne(self::FACILITY.' where f.id = ?', [$id]);
        });

        return response()->json(['ok' => true, 'request' => $row], 201);
    }

    public function updateFacility(Request $request, string $id): JsonResponse
    {
        $admin = $request->attributes->get('auth')->role === 'admin';
        $statuses = $admin ? 'disetujui,ditolak,dibatalkan,selesai' : 'dibatalkan';
        $data = $request->validate(['status' => 'required|in:'.$statuses, 'note' => 'required_if:status,ditolak|nullable|string|max:500']);
        $before = $data['status'] === 'selesai' ? 'disetujui' : 'menunggu_konfirmasi';
        try {
            $row = $this->asUser($request, function () use ($id, $data, $before) {
                $changed = Database::update('update facility_requests set status = ?, decision_note = coalesce(?, decision_note)
                    where id = ? and status = ?', [$data['status'], $data['note'] ?? null, $id, $before]);
                return $changed ? Database::selectOne(self::FACILITY.' where f.id = ?', [$id]) : null;
            });
        } catch (QueryException $error) {
            abort_if($error->getCode() === '23P01', 409, 'Jadwal bentrok dengan pengajuan yang sudah disetujui.');
            throw $error;
        }

        return $this->changed($row, 'request');
    }

    public function notifications(Request $request): array
    {
        return $this->asUser($request, fn () => [
            'notifications' => Database::select('select n.id, initcap(n.category::text) as category,
                coalesce(a.title, n.title) as title, coalesce(left(a.body, 200), n.body) as description,
                n.link, case when n.source_key like \'arrival:%\' then split_part(n.source_key, \':\', 2) end as arrival,
                n.source_key like \'gate:%\' as gate, n.created_at as "createdAt", r.read_at is not null as read'
                .NotificationFeed::VISIBLE_RECIPIENTS.' order by n.created_at desc limit 100'),
            'unread' => NotificationFeed::unreadCount(),
        ]);
    }

    public function readNotifications(Request $request, ?string $id = null): array
    {
        $changed = $this->asUser($request, fn () => Database::update('update notification_recipients set read_at = now()
            where user_id = app_uid() and read_at is null and notification_id in (select n.id'
            .NotificationFeed::VISIBLE_RECIPIENTS.' and (?::uuid is null or n.id = ?))', [$id, $id]));
        return ['ok' => true, 'changed' => $changed];
    }

    public function sigap(Request $request): array
    {
        $data = $request->validate([
            'scope' => 'nullable|in:mine,open,history',
        ]);

        $scope = $data['scope'] ?? 'mine';

        if ($scope === 'history') {
            abort_unless(
                in_array(
                    $request->attributes->get('auth')->role,
                    ['admin', 'security'],
                    true
                ),
                403,
                'Tidak punya akses.'
            );
        }

        $condition = match ($scope) {
            'mine' => 's.user_id = app_uid()',
            'open' => "s.status in ('terkirim', 'diterima', 'menuju_lokasi')",
            'history' => "s.status in ('selesai', 'dibatalkan')",
        };

        return [
            'viewer_id' => $request->attributes->get('auth')->id,
            'viewer_role' => $request->attributes->get('auth')->role,
            'alerts' => $this->asUser(
                $request,
                fn () => Database::select(
                    self::SIGAP .
                    " where $condition order by s.created_at desc limit 50"
                )
            ),
        ];
    }

    public function createSigap(Request $request): JsonResponse
    {
        $data = $request->validate(['message' => 'nullable|string|max:300']);
        try {
            $row = $this->asUser($request, function () use ($data) {
                $id = Database::scalar("insert into sigap_alerts (user_id, unit_id, contact_name, contact_phone, message)
                    select id, unit_id, full_name, phone, ? from users where id = app_uid() returning id", [$data['message'] ?? null]);
                return Database::selectOne(self::SIGAP.' where s.id = ?', [$id]);
            });
        } catch (QueryException $error) {
            abort_if($error->getCode() === '23505', 409, 'Anda masih memiliki peringatan SIGAP aktif.');
            throw $error;
        }

        return response()->json(['ok' => true, 'alert' => $row], 201);
    }

    public function updateSigap(Request $request, string $id): JsonResponse
    {
        $statuses = match ($request->attributes->get('auth')->role) {
            'admin' => 'diterima,menuju_lokasi,selesai,dibatalkan',
            'security' => 'diterima,menuju_lokasi,selesai',
            default => 'dibatalkan',
        };
        $data = $request->validate(['status' => 'required|in:'.$statuses, 'note' => 'nullable|string|max:1000']);
        $before = match ($data['status']) {
            'diterima', 'dibatalkan' => 'terkirim',
            'menuju_lokasi' => 'diterima',
            'selesai' => 'menuju_lokasi',
        };
        $row = $this->asUser($request, function () use ($id, $data, $before) {
            $changed = Database::update('update sigap_alerts set status = ?, resolution_note = coalesce(?, resolution_note)
                where id = ? and status = ?', [$data['status'], $data['note'] ?? null, $id, $before]);
            return $changed ? Database::selectOne(self::SIGAP.' where s.id = ?', [$id]) : null;
        });

        return $this->changed($row, 'alert');
    }
}
