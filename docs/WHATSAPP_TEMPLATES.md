# WhatsApp message templates to submit to Meta

Business-initiated WhatsApp messages must use **pre-approved templates**. The app refuses to send anything not listed here, and only sends to people who opted in (settings page, STOP reply honoured, consent re-checked at send time). Submit these in **WhatsApp Manager → Message templates**, category **Utility**, language **English** (`WHATSAPP_TEMPLATE_LANG`). Names must match exactly. Variables are positional.

| Name | Body | Variables |
|---|---|---|
| `ce_homework_new` | New homework: {{1}}. Due {{2}}. Open your Casa Española account to view and submit. | 1 title, 2 due date |
| `ce_homework_deadline` | Reminder: homework "{{1}}" is due {{2}}. | 1 title, 2 due date |
| `ce_class_reminder` | Reminder: {{1}} class on {{2}}. Where: {{3}}. | 1 batch, 2 time, 3 link/room |
| `ce_fee_reminder` | Fee reminder: {{1}} is due on {{2}}. You can pay online from your Casa Española account. | 1 amount, 2 due date |
| `ce_payment_success` | Payment of {{1}} received. Thank you! Your receipt is in your Casa Española account. | 1 amount |
| `ce_announcement` | New announcement from Casa Española: {{1}}. Open your account to read it. | 1 title |
| `ce_exam_results` | Results for "{{1}}" are now available in your Casa Española account. | 1 exam title |
| `ce_certificate_issued` | Congratulations! Your certificate for {{1}} is ready to download from your Casa Española account. | 1 course/level |
| `ce_demo_confirmed` | Hi {{1}}, your free Spanish demo class is confirmed for {{2}}. Where: {{3}}. See you there! | 1 name, 2 time, 3 link/place |
| `ce_new_enquiry` | New enquiry: {{1}} ({{2}}) via {{3}}. Open the admin dashboard to follow up. | 1 name, 2 course, 3 source |

Setup: Meta app → WhatsApp → add a phone number, create a permanent System User token (`WHATSAPP_ACCESS_TOKEN`), note the Phone Number ID (`WHATSAPP_PHONE_NUMBER_ID`), set the webhook callback to `https://YOUR-DOMAIN/api/webhooks/whatsapp` with your `WHATSAPP_VERIFY_TOKEN`, subscribe to **messages**, and put the app secret in `WHATSAPP_APP_SECRET`.
