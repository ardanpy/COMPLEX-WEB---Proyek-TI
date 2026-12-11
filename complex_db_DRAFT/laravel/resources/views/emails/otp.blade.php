<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Verifikasi Akun CompleX</title>
</head>

<body style="margin:0;padding:0;background:#edf2f7;font-family:Arial,sans-serif;color:#24364b;">

<table role="presentation" width="100%" cellspacing="0" cellpadding="0"
       style="background:#edf2f7;">
<tr>
<td align="center" style="padding:30px 12px;">

<table role="presentation" width="100%" cellspacing="0" cellpadding="0"
       style="max-width:580px;background:#ffffff;border-radius:16px;overflow:hidden;">

    <tr>
        <td align="center" style="background:#142e50;padding:30px 24px;">

            @if(is_file(public_path('assets/complex-houselogo.png')))
                <img
                    src="{{ $message->embed(public_path('assets/complex-houselogo.png')) }}"
                    alt="Logo CompleX"
                    width="72"
                    style="display:block;margin:0 auto 12px;"
                >
            @endif

            <h1 style="color:#ffffff;margin:0;font-size:28px;">
                CompleX
            </h1>

            <p style="color:#dbeafe;font-size:12px;margin:8px 0 0;">
                Lingkungan Nyaman, Terhubung, dan Aman
            </p>

        </td>
    </tr>

    <tr>
        <td style="padding:32px 26px;">

            <h2 style="color:#142e50;font-size:23px;margin:0 0 20px;">
                {{ $purpose === 'activation'
                    ? 'Aktivasi akun Anda'
                    : 'Atur ulang password Anda' }}
            </h2>

            <p style="font-size:15px;line-height:1.7;">
                Halo, pengguna CompleX.
            </p>

            <p style="font-size:15px;line-height:1.7;">
                @if($purpose === 'activation')
                    Gunakan kode verifikasi berikut untuk
                    menyelesaikan aktivasi akun Anda.
                @else
                    Gunakan kode verifikasi berikut untuk
                    melanjutkan pengaturan ulang password Anda.
                @endif
            </p>

            <table role="presentation" width="100%"
                   cellspacing="0" cellpadding="0"
                   style="background:#eef3fa;border-radius:12px;margin:24px 0;">

                <tr>
                    <td align="center" style="padding:24px 12px;">

                        <p style="font-size:12px;color:#64748b;margin:0;">
                            KODE VERIFIKASI
                        </p>

                        <p style="font-size:34px;font-weight:bold;letter-spacing:8px;color:#142e50;margin:16px 0;">
                            {{ $code }}
                        </p>

                        <p style="font-size:13px;color:#64748b;margin:0;">
                            Berlaku selama 10 menit
                        </p>

                    </td>
                </tr>

            </table>

            <div style="border-left:4px solid #244c7c;background:#f8fafc;padding:14px 16px;">

                <strong style="font-size:14px;">
                    Lindungi keamanan akun Anda
                </strong>

                <p style="font-size:13px;line-height:1.7;margin:8px 0 0;">
                    Jangan bagikan kode ini kepada siapa pun,
                    termasuk pengurus kompleks.
                </p>

            </div>

            <p style="font-size:13px;line-height:1.7;color:#64748b;margin-top:22px;">
                Jika Anda tidak meminta kode ini, abaikan email tersebut.
            </p>

            <p style="font-size:14px;line-height:1.7;margin-top:25px;">
                Salam,<br>
                <strong>Tim CompleX</strong>
            </p>

        </td>
    </tr>

    <tr>
        <td align="center" style="background:#f8fafc;padding:20px;border-top:1px solid #e2e8f0;">

            <p style="font-size:12px;color:#64748b;margin:0 0 6px;">
                &copy; {{ date('Y') }} CompleX
            </p>

            <p style="font-size:11px;color:#64748b;margin:0;">
                Email ini dikirim secara otomatis oleh sistem.
            </p>

        </td>
    </tr>

</table>

</td>
</tr>
</table>

</body>
</html>
