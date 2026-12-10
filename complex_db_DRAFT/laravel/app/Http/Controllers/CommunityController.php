<?php

namespace App\Http\Controllers;

use App\Support\Db;
use App\Support\ImageSanitizer;
use App\Support\UploadException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB as Database;
use Illuminate\Support\Facades\Storage;

class CommunityController extends Controller
{
    private const POST = "
        select p.id, p.body, p.created_at, coalesce(m.full_name, 'Warga') as author, m.block, m.role,
            s.like_count as likes, s.comment_count as comments_count, p.author_id = app_uid() as mine,
            exists (select 1 from post_likes l where l.post_id = p.id and l.user_id = app_uid()) as liked
        from posts p left join v_community_members m on m.id = p.author_id join v_post_stats s on s.post_id = p.id
        where p.deleted_at is null";

    private function asUser(Request $request, callable $query): mixed
    {
        return Db::as($request->attributes->get('auth')->id, $query);
    }

    public function members(Request $request): array
    {
        $filter = $request->validate(['block' => 'nullable|string|max:80']);
        $block = ($filter['block'] ?? 'all') === 'all' ? null : $filter['block'];
        return ['members' => $this->asUser($request, fn () => Database::select(
            'select id, full_name as name, block, role, id = app_uid() as mine from v_community_members
                where (?::text is null or block = ?) order by full_name, id limit 200', [$block, $block]
        ))];
    }

    public function posts(Request $request): array
    {
        $filter = $request->validate(['block' => 'nullable|string|max:80', 'sort' => 'nullable|in:newest,oldest,popular']);
        $block = ($filter['block'] ?? 'all') === 'all' ? null : $filter['block'];
        $order = match ($filter['sort'] ?? 'newest') {
            'oldest' => 'p.created_at asc',
            'popular' => 's.like_count desc, p.created_at desc',
            default => 'p.created_at desc',
        };
        return ['posts' => $this->asUser($request, function () use ($block, $order) {
            $posts = Database::select(self::POST." and (?::text is null or m.block = ?) order by $order, p.id limit 50", [$block, $block]);
            $ids = array_column($posts, 'id');
            if (!$ids) {
                return [];
            }
            $list = '{'.implode(',', $ids).'}';
            $comments = collect(Database::select("
                select c.id, c.post_id, c.body, c.created_at, coalesce(m.full_name, 'Warga') as author, c.author_id = app_uid() as mine
                from post_comments c left join v_community_members m on m.id = c.author_id
                where c.deleted_at is null and c.post_id = any(?::uuid[]) order by c.created_at, c.id", [$list]))->groupBy('post_id');
            $media = collect(Database::select('select post_id, storage_key from post_media where post_id = any(?::uuid[]) order by position',
                [$list]))->groupBy('post_id');
            foreach ($posts as $post) {
                $post->comments = $comments->get($post->id, collect())->all();
                $post->media = $media->get($post->id, collect())->pluck('storage_key')->all();
            }
            return $posts;
        })];
    }

    public function createPost(Request $request)
    {
        $data = $request->validate(['body' => 'required|string|max:1000', 'photo' => 'nullable|array|max:4', 'photo.*' => 'required|file|max:5120']);
        $keys = [];
        $sizes = [];
        $disk = Storage::disk('local');
        try {
            foreach ($request->file('photo', []) as $file) {
                $bytes = ImageSanitizer::clean(file_get_contents($file->getRealPath()));
                $key = ImageSanitizer::newKey();
                abort_unless($disk->put("community/$key", $bytes), 500);
                $keys[] = $key;
                $sizes[] = strlen($bytes);
            }
            $post = $this->asUser($request, function () use ($data, $keys, $sizes) {
                $id = Database::scalar('insert into posts (author_id, body) values (app_uid(), ?) returning id', [$data['body']]);
                foreach ($keys as $index => $key) {
                    Database::insert("insert into post_media (post_id, position, kind, mime_type, storage_key, size_bytes)
                        values (?, ?, 'image', 'image/jpeg', ?, ?)", [$id, $index + 1, $key, $sizes[$index]]);
                }
                $post = Database::selectOne(self::POST.' and p.id = ?', [$id]);
                $post->comments = [];
                $post->media = $keys;
                return $post;
            });
        } catch (\Throwable $error) {
            foreach ($keys as $key) {
                $disk->delete("community/$key");
            }
            if ($error instanceof UploadException) {
                abort(422, $error->getMessage());
            }
            throw $error;
        }
        return response()->json(['ok' => true, 'post' => $post], 201);
    }

    public function deletePost(Request $request, string $id): array
    {
        $changed = $this->asUser($request, fn () => Database::scalar(
            'select fn_community_remove_post(?)', [$id]
        ));
        abort_unless($changed, 404, 'Postingan tidak ditemukan.');
        return ['ok' => true];
    }

    private function lockVisiblePost(string $id): void
    {
        Database::select('select pg_advisory_xact_lock(hashtextextended(?::text, 56271))', [$id]);
        abort_unless(Database::scalar('select 1 from posts where id = ? and deleted_at is null', [$id]), 404, 'Postingan tidak ditemukan.');
    }

    public function like(Request $request, string $id): array
    {
        return $this->asUser($request, function () use ($id) {
            $this->lockVisiblePost($id);
            $liked = !Database::delete('delete from post_likes where post_id = ? and user_id = app_uid()', [$id]);
            if ($liked) {
                Database::insert('insert into post_likes (post_id, user_id) values (?, app_uid())', [$id]);
            }
            return ['ok' => true, 'liked' => $liked,
                'likes' => (int) Database::scalar('select like_count from v_post_stats where post_id = ?', [$id])];
        });
    }

    public function comment(Request $request, string $id)
    {
        $data = $request->validate(['body' => 'required|string|max:500']);
        $comment = $this->asUser($request, function () use ($request, $id, $data) {
            $this->lockVisiblePost($id);
            $row = Database::selectOne('insert into post_comments (post_id, author_id, body)
                values (?, app_uid(), ?) returning id, body, created_at', [$id, $data['body']]);
            $row->author = $request->attributes->get('auth')->name;
            $row->mine = true;
            return $row;
        });

        return response()->json(['ok' => true, 'comment' => $comment], 201);
    }

    public function deleteComment(Request $request, string $id): array
    {
        $changed = $this->asUser($request, fn () => Database::scalar(
            'select fn_community_remove_comment(?)', [$id]
        ));
        abort_unless($changed, 404, 'Komentar tidak ditemukan.');
        return ['ok' => true];
    }

    public function photo(Request $request, string $key)
    {
        abort_unless(ImageSanitizer::validKey($key), 404);
        $visible = $this->asUser($request, fn () => Database::scalar(
            'select 1 from post_media m join posts p on p.id = m.post_id where m.storage_key = ? and p.deleted_at is null', [$key]
        ));
        $disk = Storage::disk('local');
        abort_unless($visible && $disk->exists("community/$key"), 404);

        return response($disk->get("community/$key"), 200, [
            'Content-Type' => 'image/jpeg', 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
