const defaultOrigin = 'https://zamn.games';
const support = 'https://wa.me/message/ZDFHGX5MVYMOF1';
const numbers = new Intl.NumberFormat('ar-SA');
const price = new Intl.NumberFormat('en-SA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const expiryDate = new Intl.DateTimeFormat('ar-SA-u-ca-gregory', {
  timeZone: 'Asia/Riyadh', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit'
});

const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]
);

function layout({ origin, preheader, title, greeting, intro, detail, action, href, footnote, unsubscribe }) {
  const logo = new URL('/images/site/zamn-touch-180.png', origin).href;
  const detailHtml = detail ? `
    <table role="presentation" dir="rtl" width="100%" cellspacing="0" cellpadding="0" border="0" class="email-detail" bgcolor="#f5eefe" style="background:#f5eefe;border:1px solid #e7d7f7;border-radius:16px;margin:0;">
      <tr><td style="padding:19px 18px;">
        <table role="presentation" dir="rtl" width="100%" cellspacing="0" cellpadding="0" border="0">
          ${detail.map(([label, value, direction]) => `
            <tr>
              <td class="email-muted" style="width:42%;padding:6px 0 6px 8px;color:#68567b;font-size:14px;vertical-align:top;">${escape(label)}</td>
              <td dir="${direction || 'rtl'}" align="left" style="width:58%;padding:6px 8px 6px 0;color:inherit;text-align:left;font-size:15px;font-weight:700;overflow-wrap:anywhere;">${escape(value)}</td>
            </tr>`).join('')}
        </table>
      </td></tr>
    </table>` : '';

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>${escape(title)}</title>
  <style>
    @media (prefers-color-scheme: dark) {
      .email-canvas { background:#1b1224 !important; }
      .email-card { background:#271a35 !important; color:#fff3ff !important; border-color:#533e65 !important; }
      .email-heading { background:#382052 !important; }
      .email-detail { background:#342444 !important; border-color:#58426e !important; }
      .email-muted { color:#ded0e9 !important; }
      .email-footer { background:#301f40 !important; border-color:#58426e !important; }
      .email-footer a { color:#e1c7ff !important; }
    }
    @media (max-width:480px) {
      .email-outer { padding:14px 10px !important; }
      .email-section { padding-right:20px !important; padding-left:20px !important; }
      .email-title { font-size:29px !important; }
    }
  </style>
</head>
<body class="email-canvas" style="margin:0;padding:0;background:#f5effa;font-family:Tahoma,Arial,sans-serif;color:#2b193e;-webkit-text-size-adjust:100%;">
  <div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;">${escape(preheader)}</div>
  <table role="presentation" dir="rtl" width="100%" cellspacing="0" cellpadding="0" border="0" class="email-canvas" bgcolor="#f5effa" style="background:#f5effa;">
    <tr><td align="center" class="email-outer" style="padding:28px 12px;">
      <!--[if mso]><table role="presentation" width="560" align="center"><tr><td><![endif]-->
      <table role="presentation" dir="rtl" width="100%" cellspacing="0" cellpadding="0" border="0" class="email-card" bgcolor="#ffffff" style="width:100%;max-width:560px;background:#ffffff;border:1px solid #e7d7f2;border-radius:19px;overflow:hidden;text-align:right;color:#2b193e;">
        <tr><td class="email-heading email-section" bgcolor="#422365" style="padding:24px 32px 28px;background:#422365;color:#ffffff;border-top:5px solid #d3b5ff;">
          <table role="presentation" dir="rtl" cellspacing="0" cellpadding="0" border="0" style="color:#ffffff;">
            <tr>
              <td style="vertical-align:middle;padding-left:12px;"><img src="${escape(logo)}" width="42" height="42" alt="" style="display:block;border:0;border-radius:11px;"></td>
              <td style="vertical-align:middle;font-size:17px;font-weight:700;">ألعاب زامن</td>
            </tr>
          </table>
          <h1 class="email-title" style="margin:19px 0 0;font-size:34px;line-height:1.35;font-weight:800;color:#fff9ef;">${escape(title)}</h1>
        </td></tr>
        <tr><td class="email-section" style="padding:25px 32px 30px;font-size:16px;line-height:1.8;">
          <p style="margin:0 0 8px;font-weight:700;">${escape(greeting)}</p>
          <p style="margin:0 0 20px;">${escape(intro)}</p>
          ${detailHtml}
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:${detail ? '20px' : '0'} 0 0;">
            <tr><td bgcolor="#5a269f" style="background:#5a269f;border-radius:10px;mso-padding-alt:12px 20px;">
              <a href="${escape(href)}" style="display:inline-block;padding:12px 20px;color:#ffffff;font-size:16px;font-weight:700;text-decoration:none;">${escape(action)}</a>
            </td></tr>
          </table>
          ${footnote ? `<p class="email-muted" style="margin:15px 0 0;color:#68567b;font-size:13px;line-height:1.7;">${escape(footnote)}</p>` : ''}
        </td></tr>
        <tr><td class="email-footer email-section" bgcolor="#f8f2fc" style="padding:15px 32px;background:#f8f2fc;border-top:1px solid #eadcf2;font-size:13px;line-height:1.8;">
          <strong>فريق ألعاب زامن</strong>
          <span aria-hidden="true">&nbsp; · &nbsp;</span><a href="${support}" style="color:#5a269f;text-decoration:underline;">الدعم</a>
          ${unsubscribe ? `<span aria-hidden="true">&nbsp; · &nbsp;</span><a href="${escape(unsubscribe)}" style="color:#5a269f;text-decoration:underline;">إلغاء الاشتراك</a>` : ''}
        </td></tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td></tr>
  </table>
</body>
</html>`;
}

function greet(name, opener = 'هلا') {
  const first = typeof name === 'string' ? name.trim().split(/\s+/, 1)[0].slice(0, 40) : '';
  return first ? opener + ' يا ' + first + '،' : opener + ' بك،';
}

export function checkoutReminderEmail({ origin = defaultOrigin, name, orderId, product, amount, games, expiresAt, href }) {
  const subject = 'طلبك في ألعاب زامن بانتظار الدفع';
  const title = 'كمّل طلبك';
  const greeting = greet(name, 'أهلًا');
  const intro = 'باقي خطوة لإضافة طلبك إلى حسابك. إذا حاب تكمل، ترجع لنفس صفحة الدفع من الزر أدناه.';
  const validUntil = expiryDate.format(expiresAt);
  const orderReference = orderId.slice(-8).toUpperCase();
  const amountLabel = price.format(amount / 100) + ' ريال';
  const detail = [['الطلب', product], ['قيمة الطلب', amountLabel], ['عدد الألعاب', numbers.format(games), 'ltr'], ['مرجع الطلب', orderReference, 'ltr']];
  const footnote = 'رابط الدفع صالح حتى ' + validUntil + ' بتوقيت الرياض. إذا دفعت بالفعل، تقدر تتجاهل الرسالة.';
  const action = 'إكمال الدفع';
  const preheader = 'ارجع لطلبك واستكمل الدفع لإضافة اللعبة إلى حسابك.';
  return {
    subject,
    html: layout({ origin, preheader, title, greeting, intro, detail, action, href, footnote }),
    text: [greeting, '', intro, '', ...detail.map(([label, value]) => label + ' — ' + value), '',
      action, href, '', footnote, '', 'فريق ألعاب زامن', 'الدعم — ' + support].join('\n')
  };
}

export function welcomeEmail({ origin = defaultOrigin, name, unsubscribe } = {}) {
  const subject = 'حيّاك في زامن. وش تلعبون اليوم؟';
  const title = 'جمعتكم تبدأ بلعبة';
  const preheader = 'حسابك جاهز، وتقدر تجرّب كل ألعاب زامن مجانًا.';
  const greeting = greet(name);
  const intro = 'حسابك جاهز، وتقدر تجرّب كل ألعاب زامن مجانًا. اختاروا حروف، تحدّي الصور، أو المليون وابدؤوا اللعب من المتصفح.';
  const action = 'جرّب الألعاب مجانًا';
  const href = new URL('/#games-list', origin).href;
  return {
    subject,
    html: layout({ origin, preheader, title, greeting, intro, action, href, unsubscribe }),
    text: [greeting, '', intro, '', action, href, '', 'فريق ألعاب زامن', 'الدعم — ' + support,
      ...(unsubscribe ? ['إلغاء الاشتراك — ' + unsubscribe] : [])].join('\n')
  };
}
