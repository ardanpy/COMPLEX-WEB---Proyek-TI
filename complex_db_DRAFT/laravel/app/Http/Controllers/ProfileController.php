<?php

namespace App\Http\Controllers;

use App\Support\Db;
use App\Support\ImageSanitizer;
use App\Support\UploadException;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB as Database;
use Illuminate\Support\Facades\Storage;

class ProfileController extends Controller
{
    private const BILLS = "
        select d.id, b.name as block, un.house_number, d.period, d.amount_idr as amount, d.due_date,
            initcap(replace(d.status::text, '_', ' ')) as status, d.status as status_raw, d.paid_at, d.note,
            p.id as proof_id, p.status as proof_status, p.reject_reason, p.paid_amount, p.paid_on
        from dues_bills d join units un on un.id = d.unit_id join blocks b on b.id = un.block_id
        left join lateral (
            select id, status, reject_reason, paid_amount, paid_on from dues_payment_proofs
            where bill_id = d.id order by created_at desc, id desc limit 1
        ) p on true";

    private function asUser(Request $request, callable $query): mixed
    {
        return Db::as($request->attributes->get('auth')->id, $query);
    }

    private function currentProfile(): object
    {
        return Database::selectOne('select u.id, u.full_name as name, u.email, u.phone, u.role, b.name as block,
            un.house_number, u.photo_storage_key as photo from users u
            left join units un on un.id = u.unit_id left join blocks b on b.id = un.block_id where u.id = app_uid()');
    }

    public function show(Request $request): array
    {
        return ['profile' => $this->asUser($request, function () {
            $p = $this->currentProfile();
            if ($p && $p->role === 'security') {
                $p->guard_shift = Database::scalar("select
                    to_char(case when g.slot = 1 then c.shift_start else c.shift_start + c.shift_hours * interval '1 hour' end, 'HH24:MI')
                    || ' - ' ||
                    to_char(case when g.slot = 1 then c.shift_start + c.shift_hours * interval '1 hour' else c.shift_start end, 'HH24:MI')
                    from v_guard_contacts g cross join security_shift_config c
                    where c.id and c.configured and g.user_id = app_uid() limit 1");
            }
            return $p;
        })];
    }

    public function update(Request $request): array
    {
        abort_if(array_diff(array_keys($request->all()), ['phone']) !== [], 422, 'Hanya nomor HP yang dapat diubah lewat profil.');
        $data = $request->validate(['phone' => 'required|string|max:32|regex:/^[0-9+ ()-]+$/']);
        $phone = preg_replace('/\D/', '', $data['phone'] ?? '') ?: null;
        if ($phone !== null && str_starts_with($phone, '0')) {
            $phone = '62'.substr($phone, 1);
        }
        abort_if($phone !== null && (strlen($phone) < 8 || strlen($phone) > 15), 422, 'Nomor telepon harus 8 sampai 15 digit.');
        abort_if($data['phone'] !== null && $phone === null, 422, 'Nomor telepon tidak valid.');

        return $this->asUser($request, function () use ($phone) {
            Database::update('update users set phone = ? where id = app_uid()', [$phone]);
            return ['ok' => true, 'profile' => $this->currentProfile()];
        });
    }

    public function activity(Request $request): array
    {
        return ['items' => $this->asUser($request, fn () => Database::select(
            "select occurred_at as at, action, entity,
                case action when 'login_ok' then 'Masuk' when 'password_set' then 'Mengatur password'
                else replace(action, '_', ' ') end as label from fn_my_activity(30)"
        ))];
    }

    public function uploadPhoto(Request $request): array
    {
        $photo = $this->savePhoto($request, 'profile');
        $disk = Storage::disk('local');
        try {
            [$old, $profile] = $this->asUser($request, function () use ($photo) {
                $old = Database::selectOne('select photo_storage_key from users where id = app_uid() for update')?->photo_storage_key;
                Database::update('update users set photo_storage_key = ? where id = app_uid()', [$photo]);
                return [$old, $this->currentProfile()];
            });
        } catch (\Throwable $error) {
            $disk->delete("profile/$photo");
            throw $error;
        }
        if ($old) {
            $disk->delete("profile/$old");
        }
        return ['ok' => true, 'profile' => $profile];
    }

    public function deletePhoto(Request $request): array
    {
        [$key, $profile] = $this->asUser($request, function () {
            $key = Database::selectOne(
                'select photo_storage_key from users where id = app_uid() for update'
            )?->photo_storage_key;
            if ($key !== null) {
                abort_unless(Database::update(
                    'update users set photo_storage_key = null where id = app_uid()'
                ) === 1, 409, 'Foto gagal dihapus.');
            }
            return [$key, $this->currentProfile()];
        });
        if ($key && ImageSanitizer::validKey($key)) {
            $disk = Storage::disk('local');
            if ($disk->exists("profile/$key") && !$disk->delete("profile/$key")) {
                report(new \RuntimeException('Gagal membersihkan berkas foto profil.'));
            }
        }
        return ['ok' => true, 'profile' => $profile];
    }

    public function photo(Request $request)
    {
        $key = $this->asUser($request, fn () => $this->currentProfile()->photo);
        return $this->sendPhoto('profile', $key);
    }

    public function bills(Request $request): array
    {
        $data = $request->validate(['offset' => 'sometimes|integer|min:0']);
        $rows = $this->asUser($request, fn () => Database::select(
            self::BILLS.' order by d.period desc, d.id limit 101 offset ?', [(int) ($data['offset'] ?? 0)]
        ));
        return ['bills' => array_slice($rows, 0, 100), 'has_more' => count($rows) > 100];
    }

    public function uploadProof(Request $request, string $id)
    {
        $data = $request->validate(['amount' => 'required|integer|between:1,999999999999',
            'paid_on' => 'required|date_format:Y-m-d|before_or_equal:today',
            'method' => 'nullable|in:transfer,tunai,qris', 'note' => 'nullable|string|max:300']);
        $photo = $this->savePhoto($request, 'dues');
        try {
            $bill = $this->asUser($request, function () use ($id, $data, $photo) {
                Database::insert('insert into dues_payment_proofs (bill_id, uploaded_by, storage_key, paid_amount, paid_on, method, note)
                    values (?, app_uid(), ?, ?, ?, ?, ?)', [$id, $photo, $data['amount'], $data['paid_on'],
                    $data['method'] ?? null, $data['note'] ?? null]);
                return Database::selectOne(self::BILLS.' where d.id = ?', [$id]);
            });
        } catch (\Throwable $error) {
            Storage::disk('local')->delete("dues/$photo");
            if ($error instanceof QueryException) {
                abort_if($error->getCode() === '23505', 409, 'Bukti untuk tagihan ini sedang diverifikasi.');
                abort_if($error->getCode() === '42501', 403, 'Tagihan tidak tersedia untuk pengajuan bukti bayar.');
            }
            throw $error;
        }
        return response()->json(['ok' => true, 'bill' => $bill], 201);
    }

    public function proofPhoto(Request $request, string $id)
    {
        $key = $this->asUser($request, fn () => Database::scalar('select storage_key from dues_payment_proofs where id = ?', [$id]));
        return $this->sendPhoto('dues', $key);
    }

    public function reviewProof(Request $request, string $id): array
    {
        $data = $request->validate(['status' => 'required|in:diterima,ditolak',
            'reason' => 'required_if:status,ditolak|nullable|string|max:300']);
        $changed = $this->asUser($request, fn () => Database::update(
            "update dues_payment_proofs set status = ?, reject_reason = ? where id = ? and status = 'menunggu'",
            [$data['status'], $data['status'] === 'ditolak' ? $data['reason'] : null, $id]
        ));
        abort_unless($changed, 404, 'Bukti bayar tidak ditemukan atau sudah diverifikasi.');
        return ['ok' => true];
    }

    private function savePhoto(Request $request, string $directory): string
    {
        $file = $request->file('photo');
        abort_unless($file && $file->isValid(), 422, 'Foto wajib diunggah.');
        try {
            $data = ImageSanitizer::clean(file_get_contents($file->getRealPath()));
        } catch (UploadException $error) {
            abort(422, $error->getMessage());
        }
        $key = ImageSanitizer::newKey();
        abort_unless(Storage::disk('local')->put("$directory/$key", $data), 500);
        return $key;
    }

    private function sendPhoto(string $directory, ?string $key)
    {
        $disk = Storage::disk('local');
        abort_unless($key && ImageSanitizer::validKey($key) && $disk->exists("$directory/$key"), 404);

        return response($disk->get("$directory/$key"), 200, [
            'Content-Type' => 'image/jpeg', 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
