<?php

namespace App\Support;

use Illuminate\Support\Facades\DB as Database;

class NotificationFeed
{
    public const VISIBLE_RECIPIENTS = '
        from notification_recipients r join notifications n on n.id = r.notification_id
        left join announcements a on a.id = n.announcement_id and a.deleted_at is null
        where r.user_id = app_uid()
          and lower(n.category::text) not in (\'komunitas\', \'community\')
          and (n.announcement_id is null or a.id is not null)';

    public static function unreadCount(): int
    {
        return (int) Database::scalar('select count(*)'.self::VISIBLE_RECIPIENTS.' and r.read_at is null');
    }
}
