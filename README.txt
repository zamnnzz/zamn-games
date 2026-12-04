Zamn new design V5
- فرز الالعاب: حروف والوف (2) / تحدي الصور (3) / العاب أخرى (4)
- إصلاح عرض الكمبيوتر ليبقى 2/3/4 فوق 900px
- إصلاح خروج عناصر البطاقة بواسطة grid داخلي و overflow
- على التابلت عمودان، وعلى الجوال عمود واحد

ADMIN ANALYTICS (2026-08):
- /admin/ shows privacy-respecting session timelines and click events, not screen video.
- It requires Firebase Authentication Email/Password and Realtime Database rules that restrict analytics reads to admins.
- Public tracking never records input field values, phone numbers, activation codes, passwords, or typed text.
- Legacy photo ownership migration automatically grants code [current photo code] to owners of old unique codes 1850 or 17007.
- Historical code [legacy code] is NOT auto-migrated because it overlaps with the current Horof game code and cannot be distinguished safely.

BAYNANA EMAIL ACCOUNTS
- Registration requires the player’s name, email, password, and the verification code sent through SendPulse. The name is saved to the account when the email is verified. Password sign-in works after verification, including after the session expires.
- Existing players who previously signed in by email code can choose «سجّل جديد» with the same address to set their password and keep their progress. Keep the existing BAYNANA_EMAIL_SECRET to preserve account IDs and sessions.
- Keep the original BAYNANA_EMAIL_FIREBASE_URL and BAYNANA_EMAIL_FIREBASE_CREDENTIALS for account records and rounds. Installations using a single database can omit both variables and use FIREBASE_SERVICE_ACCOUNT_JSON. Keep the existing BAYNANA_EMAIL_SECRET. Verification and password reset use SENDPULSE_API_KEY and the verify@zamn.games sender.
- In Firebase Realtime Database, keep baynanaEmailAuth, baynanaEmailLoginQuota, baynanaEmailHourlyQuota, and baynanaEmailPlayers accessible only through the Admin SDK. Review ancestor read and write rules, which also grant access to descendants. Keep existing rules for other site features when deploying.
- Password recovery for verified accounts sends a separate email code. After verification, the player sets and confirms a new password, then signs in again. Recovery revokes previous sessions.
- Signed-in Baynana rounds are saved under baynanaEmailPlayers/{account ID}/rounds. Existing rounds from the same email account on a device sync when that account opens the game. Zamn store purchases remain in customers/{phone}/purchases and unlock the library for that phone number. The Baynana packages page currently has no checkout.

SHARED ZAMN ACCOUNT
- The email session works across Zamn Games and Baynana on the same origin. Existing Baynana credentials and round history use their current database paths and session secret.
- In Zamn Games, signed-in customers can submit a legacy purchase recovery request using their purchase phone number. Saudi numbers accept 05…, 5… and +9665…. The account shows the request status.
- The verified Zamn account m.o.a.t1427@gmail.com opens /admin/. Review the order and account in the pending queue before approving. Approval links the legacy games to the specified customer account. Rejection leaves ownership unchanged. The same panel contains support messages, customer game management, activation stats and visitor sessions.
- New recovery requests notify the administrator through the same Resend integration used for support (RESEND_API_KEY and SUPPORT_EMAIL_FROM). A saved request remains available in the queue if the notification fails, and the administrator can retry from the queue.
- Store orders are read through FIREBASE_SERVICE_ACCOUNT_JSON. In a split configuration, zamnPurchaseLinks lives in the account database and emailPurchasesV1 lives in the store database. Keep these paths private in Realtime Database rules.

Stream embedded checkout for Zamn Games
- Configure the server-side Vercel variables ZAMN_STREAM_API_KEY (Stream's Base64 x-api-key), ZAMN_STREAM_ORIGIN (exact HTTPS origin with no path or trailing slash), ZAMN_STREAM_WEBHOOK_SECRET, and ZAMN_STREAM_PRODUCT_IDS (JSON object that maps Zamn product keys to distinct Stream product UUIDs). Use Stream sandbox credentials on the test deployment first. Zamn purchase buttons require an authenticated email account. Signed-in buyers use Salla for products without a Stream mapping.
- Use one-time Stream products in SAR with the exact totals in api/_lib/zamn-stream-catalog.json, including any tax charged by Stream. Keys are the individual game slugs or bundle-complete, bundle-seven, bundle-classic, bundle-new, and bundle-duo. Invalid or mismatched links are rejected before they reach the buyer.
- Subscribe to INVOICE_COMPLETED in Stream at https://<checkout-host>/api/zamn-stream?webhook=1. The response page and signed webhook verify the invoice and grant the games in the existing Zamn account library. Keep zamnStreamOrdersV1, zamnStreamLimitsV1, and the existing account purchase/grant fields server-write only in Firebase. Refund handling remains an operations step.
- For Apple Pay, register the exact checkout hostname, serve Stream's domain-association file unchanged at /.well-known/apple-developer-merchantid-domain-association over HTTPS without redirects, then verify the host in Stream.
- Developer references: https://docs.streampay.sa/embedded-checkout/ and https://docs.streampay.sa/webhooks/.
