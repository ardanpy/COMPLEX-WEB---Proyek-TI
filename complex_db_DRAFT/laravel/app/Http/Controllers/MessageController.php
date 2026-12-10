<?php

namespace App\Http\Controllers;

use App\Support\Db;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB as Database;

class MessageController extends Controller
{
    private function asUser(Request $request, callable $query): mixed
    {
        return Db::as($request->attributes->get('auth')->id, $query);
    }

    public function contacts(Request $request): array
    {
        $data = $request->validate(['q' => 'nullable|string|max:100']);
        return ['contacts' => $this->asUser($request, fn () => Database::select(
            "select id, name, role, block from v_message_contacts
             where id <> app_uid() and strpos(lower(concat_ws(' ', name, role, block)), lower(?)) > 0
             order by name, id limit 50",
            [$data['q'] ?? '']
        ))];
    }

    public function inbox(Request $request): array
    {
        return ['conversations' => $this->asUser($request, fn () => Database::select(
            "with visible as (
                select *, case when sender_id = app_uid() then recipient_id else sender_id end as peer
                from direct_messages
                where sender_id = app_uid() or recipient_id = app_uid()
             ), latest as (
                select distinct on (peer) peer, id, body, created_at, sender_id = app_uid() as outgoing
                from visible order by peer, id desc
             ), unread as (
                select peer, count(*) as count from visible where recipient_id = app_uid() and read_at is null group by peer
             )
             select l.peer as id, coalesce(c.name, 'Akun nonaktif') as name, c.role, c.block,
                l.body, l.created_at, l.outgoing, coalesce(u.count, 0) as unread
             from latest l left join unread u on u.peer = l.peer left join v_message_contacts c on c.id = l.peer
             order by l.id desc limit 100"
        ))];
    }

    public function thread(Request $request, string $contact): array
    {
        $data = $request->validate(['before' => 'nullable|integer|min:1']);
        abort_if(strtolower($contact) === $request->attributes->get('auth')->id, 404);
        return $this->asUser($request, function () use ($contact, $data) {
            $peer = Database::selectOne('select id, name, role, block from v_message_contacts where id = ?', [$contact]);
            $before = $data['before'] ?? null;
            $messages = Database::select(
                "select id::text as id, body, created_at, read_at, sender_id = app_uid() as outgoing
                 from direct_messages
                 where ((sender_id = app_uid() and recipient_id = ?)
                     or (recipient_id = app_uid() and sender_id = ?))
                   and (?::bigint is null or id < ?::bigint)
                 order by direct_messages.id desc limit 51",
                [$contact, $contact, $before, $before]
            );
            abort_unless($peer || $messages || $before !== null && Database::scalar(
                'select 1 from direct_messages where sender_id = ? or recipient_id = ? limit 1', [$contact, $contact]
            ), 404, 'Penerima tidak ditemukan.');
            return [
                'contact' => $peer ?? ['id' => $contact, 'name' => 'Akun nonaktif'],
                'can_send' => (bool) $peer,
                'has_older' => count($messages) > 50,
                'messages' => array_reverse(array_slice($messages, 0, 50)),
            ];
        });
    }

    public function send(Request $request, string $contact): JsonResponse
    {
        $data = $request->validate(['body' => 'required|string|max:2000']);
        abort_if(strtolower($contact) === $request->attributes->get('auth')->id, 422, 'Pilih akun lain sebagai penerima pesan.');
        $message = $this->asUser($request, fn () => Database::selectOne(
            "insert into direct_messages (sender_id, recipient_id, body)
             select app_uid(), id, ? from v_message_contacts where id = ?
             returning id::text as id, body, created_at, read_at, true as outgoing",
            [$data['body'], $contact]
        ));
        abort_unless($message, 404, 'Penerima tidak ditemukan.');
        return response()->json(['message' => $message], 201);
    }

    public function read(Request $request, string $contact): array
    {
        $data = $request->validate(['through' => 'required|integer|min:1']);
        $updated = $this->asUser($request, fn () => Database::update(
            'update direct_messages set read_at = now()
             where recipient_id = app_uid() and sender_id = ? and id <= ? and read_at is null',
            [$contact, $data['through']]
        ));

        return ['updated' => $updated];
    }
}
