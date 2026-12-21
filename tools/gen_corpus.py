#!/usr/bin/env python3
"""Generate the SecondLook corpus (data.js).

Honest-labelling note: every message here is synthetic, written for this
project from the public *patterns* of common scam / legitimate messages
(delivery-fee texts, bank-suspension lures, prize claims, real receipts,
school notices,...). No real person's messages are included.

Train and test use *different template families* (different sentence
structures), so the held-out evaluation measures generalisation to unseen
phrasing, not memorisation of the same templates. Slot values (brands,
amounts, deadlines) vary with a fixed seed for reproducibility.
"""
import json, random, pathlib

rng = random.Random(20261221)
BRANDS = ["ParcelPost", "QuickShip", "NorthBank", "MetroBank", "StreamBox",
"CloudMail", "ShopMart", "PayPocket", "HealthCare+", "RailPass"]
AMTS = ["$1.99", "$2.99", "$4.50", "$12.00", "$49.99", "¥300", "¥1,200"]
TIMES = ["24 hours", "12 hours", "today", "2 hours", "48 hours"]
# Train and test use DISJOINT link pools so held-out evaluation cannot
# memorise specific scam domains.
BAD_URLS = ["https://parcelpost-track.net/pay", "http://northbank-secure-login.com/verify",
"https://bit.ly/pp-redeliver", "https://metrobank.account-check.xyz/login",
"http://streambox-billing.top/update", "https://shopmart-prize-claim.click/win",
"https://paypocket-verify.net/secure", "http://cloudmail-storage-full.site/upgrade"]
BAD_URLS_TEST = ["https://quickship-redelivery.site/confirm", "http://paypocket-secure-check.top/login",
"https://tinyurl.com/parcel-fee", "https://cloudmail.verify-account.click/signin",
"http://railpass-refund-claim.online/apply", "https://streambox.account-restore.xyz/billing",
"https://shopmart-winner-prize.site/claim", "http://healthcareplus-billing-check.work/pay"]
GOOD_URLS = ["https://www.parcelpost.example/track", "https://www.northbank.example/statements",
"https://school.example/portal", "https://www.railpass.example/tickets"]
GOOD_URLS_TEST = ["https://www.quickship.example/tracking", "https://www.metrobank.example/account",
"https://library.example/reservations", "https://www.streambox.example/billing"]
BAD_URLS_ACTIVE = BAD_URLS
GOOD_URLS_ACTIVE = GOOD_URLS

def pick(xs): return rng.choice(xs)
NAMES=["Alex","Maria","Ken","Yuki","Sara","Tom","Emma","Liam","Aoi","Ren"]
DAYS=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"]
CLOCK=["9:00","10:30","12:30","14:00","15:30","17:00","18:45"]
ROOMS=["204","301","B12","the gym","the library","room 105"]

# ---------------- TRAIN templates (family A) ----------------
SCAM_TRAIN = [
    lambda: f"【{pick(BRANDS)}】異常なログインを検知しました。アカウント保護のため、こちらから今すぐ確認してください：{pick(BAD_URLS_ACTIVE)}",
    lambda: f"【{pick(BRANDS)}】アカウントの安全確認が必要です。{pick(TIMES)}以内にこちらからログインして確認してください：{pick(BAD_URLS_ACTIVE)}",
    lambda: f"Your {pick(BRANDS)} delivery is on hold. A redelivery fee of {pick(AMTS)} must be paid today: {pick(BAD_URLS_ACTIVE)}",
    lambda: f"お客様のカードが不正利用の疑いで利用制限されています。解除手続きはこちらから今すぐ行ってください：{pick(BAD_URLS_ACTIVE)}",
    lambda: f"You have an unclaimed reward of {pick(AMTS)} expiring today. Confirm your details to receive it: {pick(BAD_URLS_ACTIVE)}",
    lambda: f"【{pick(BRANDS)}】ご利用料金のお支払いが確認できませんでした。サービス停止を避けるため、本日中にこちらからお手続きください：{pick(BAD_URLS_ACTIVE)}",
    lambda: f"Your {pick(BRANDS)} account will be deleted within {pick(TIMES)} unless you confirm your login details here: {pick(BAD_URLS_ACTIVE)}",
    lambda: f"配送業者を装った不在通知です。再配達料{pick(AMTS)}のお支払いが必要です。こちらからカード情報を入力してください：{pick(BAD_URLS_ACTIVE)}",
    lambda: f"Final warning: unusual sign-in attempts on your {pick(BRANDS)} account. Lock it now by entering the code we sent: {pick(BAD_URLS_ACTIVE)}",
    lambda: f"あなたの番号が{pick(AMTS)}のキャッシュバック対象に選ばれました。受け取り期限は本日中です。手続きはこちら：{pick(BAD_URLS_ACTIVE)}",
lambda: f"Dear customer, your parcel could not be delivered. Confirm your delivery details within {pick(TIMES)} or it will be returned: {pick(BAD_URLS_ACTIVE)}",
lambda: f"[{pick(BRANDS)}] Unusual activity detected. Your account has been suspended. Verify your identity immediately to restore access: {pick(BAD_URLS_ACTIVE)}",
lambda: f"Congratulations! You have won a {pick(AMTS)} gift card. Claim your prize now before it expires: {pick(BAD_URLS_ACTIVE)}",
lambda: f"Final notice: a customs fee of {pick(AMTS)} is required to release your package. Pay within {pick(TIMES)}: {pick(BAD_URLS_ACTIVE)}",
lambda: f"Your {pick(BRANDS)} subscription payment failed. Update your billing information now to avoid cancellation: {pick(BAD_URLS_ACTIVE)}",
lambda: f"URGENT: your bank account will be frozen today. Confirm your password and card number here: {pick(BAD_URLS_ACTIVE)}",
lambda: f"You are eligible for a tax refund of {pick(AMTS)}. Submit your bank details to receive it: {pick(BAD_URLS_ACTIVE)}",
lambda: f"Work from home and earn {pick(AMTS)} per day. No experience needed. Start now, limited spots: {pick(BAD_URLS_ACTIVE)}",
lambda: f"Hi Mum, I lost my phone, this is my new number. Please send money urgently, I will explain later.",
lambda: f"Your electricity will be disconnected within {pick(TIMES)} due to unpaid bills. Pay immediately: {pick(BAD_URLS_ACTIVE)}",
lambda: f"お荷物のお届けに失敗しました。再配達の手続きはこちらから24時間以内にお願いします：{pick(BAD_URLS_ACTIVE)}",
lambda: f"あなたのアカウントは一時停止されました。本人確認のため、パスワードを入力してください：{pick(BAD_URLS_ACTIVE)}",
lambda: f"おめでとうございます！{pick(AMTS)}相当のポイントが当選しました。今すぐ受け取り手続きをしてください：{pick(BAD_URLS_ACTIVE)}",
lambda: f"未払い料金があります。本日中に支払わないと法的措置を取ります。こちらからお支払いください：{pick(BAD_URLS_ACTIVE)}",
lambda: f"暗号資産で月収が10倍に。無料セミナーへの参加はこちら、残りわずかです：{pick(BAD_URLS_ACTIVE)}",
lambda: f"Mum, my phone broke so I am texting from a friend's number. I need {pick(AMTS)} sent today, please hurry.",
lambda: f"Hi Dad, I dropped my phone in water. This is my temporary number, can you transfer some money for a replacement?",
lambda: f"Security alert: someone tried to sign in to your {pick(BRANDS)} account. Secure it now by entering your verification code: {pick(BAD_URLS_ACTIVE)}",
lambda: f"Your storage is 99% full. Upgrade now or your photos will be deleted within {pick(TIMES)}: {pick(BAD_URLS_ACTIVE)}",
lambda: f"Dear winner, your phone number was selected in our lottery. Send a processing fee of {pick(AMTS)} to claim: {pick(BAD_URLS_ACTIVE)}",
]
LEGIT_TRAIN = [
    lambda: f"Sign in to your work account at https://login.microsoftonline.com/common with your usual credentials.",
    lambda: f"ヤマト運輸です。お荷物の追跡はこちら https://kuronekoyamato.co.jp/track からどうぞ。お支払いは不要です。",
    lambda: f"Check your tax account securely at https://login.service.gov.uk/signin - sign in with your usual credentials.",
    lambda: f"[{pick(BRANDS)}] Your account summary is ready at https://www.metrobank.example/summary and in the official app.",
    lambda: f"ご利用明細を更新しました。公式サイト https://www.metrobank.example/meisai からご確認ください。パスワードを聞くことはありません。",
    lambda: f"The book you reserved has arrived at the library counter. Opening hours: https://library.example/hours",
    lambda: f"配送状況を更新しました。公式サイト https://www.quickship.example/track で追跡できます。お支払いは不要です。",
    lambda: f"ご利用明細を更新しました。公式アプリまたは公式サイト https://www.northbank.example/statements からご確認ください。パスワードを聞くことはありません。",
    lambda: f"【{pick(BRANDS)}】配送状況を更新しました。公式サイト https://www.parcelpost.example/track で追跡できます。お支払いは不要です。",
    lambda: f"{pick(BRANDS)} alert: a payment of {pick(AMTS)} was made with your card ending {rng.randint(1000,9999)}. If this was not you, call us on the number on your card.",
    lambda: f"明日の配送は{pick(CLOCK)}から{pick(CLOCK)}の予定です。アプリで追跡できます。お支払いは不要です。",
    lambda: f"【{pick(BRANDS)}】カードご利用のお知らせです。金額は{pick(AMTS)}です。身に覚えがない場合はカード裏面の番号へご連絡ください。",
    lambda: f"本日のお届けが完了しました。荷物は宅配ボックスに入れてあります。ご確認ください。",
    lambda: f"明日の{pick(CLOCK)}から体育館で部活動を行います。持ち物はこちらで用意しますので、飲み物だけ持参してください。",
    lambda: f"図書館からのお知らせです。予約された本の準備ができました。カウンターでお受け取りください。開館時間は{pick(CLOCK)}までです。",
    lambda: f"学校からの連絡です。{pick(DAYS)}の時間割変更はこちらで確認できます。提出物の期限もあわせてご確認ください。",
    lambda: f"【ヤマト運輸】お荷物は本日{pick(CLOCK)}頃にお届け予定です。追跡・再配達は公式サイト https://www.yamato.co.jp/track からどうぞ。料金はかかりません。",
    lambda: f"【佐川急便】お荷物をお預かりしました。配達状況は公式サイト https://www.sagawa.co.jp/tracking でご確認ください。",
    lambda: f"ご注文ありがとうございました。明細と配送状況は公式サイト https://www.rakuten.co.jp/order でご確認いただけます。",
    lambda: f"[{pick(BRANDS)}] Security notice: a new sign-in to your account was recognised. If this was you, no action is needed. Review devices in the official app.",
    lambda: f"Your {pick(BRANDS)} statement is ready to view: {pick(GOOD_URLS_ACTIVE)} - sign in as usual, we never ask for passwords by message.",
    lambda: f"Delivery booked for {pick(DAYS)}: follow your parcel here {pick(GOOD_URLS_ACTIVE)} or in the app. No fees are due.",
    lambda: f"School portal update: {pick(DAYS)} timetable and report deadlines are posted at {pick(GOOD_URLS_ACTIVE)} for students and parents.",
lambda: f"Your {pick(BRANDS)} parcel is out for delivery today between 14:00 and 16:00. Track it in the app or at {pick(GOOD_URLS_ACTIVE)}",
lambda: f"[{pick(BRANDS)}] Your monthly statement is ready. Sign in through our official app to view it. We will never ask for your password by message.",
lambda: f"Reminder: your dentist appointment is {pick(DAYS)} at {pick(CLOCK)}. Reply C to confirm or call the clinic to reschedule.",
lambda: f"Hi {pick(NAMES)}, are we still meeting for lunch at {pick(CLOCK)} near the station? Let me know if you are running late.",
lambda: f"Your verification code is 482913. It expires in 10 minutes. Do not share this code with anyone.",
lambda: f"Receipt: {pick(BRANDS)} order #{rng.randint(10000,99999)} confirmed, total {pick(AMTS)}. Your items ship within 2 business days.",
lambda: f"School notice: {pick(DAYS)} classes start at {pick(CLOCK)} as usual. Please bring your textbook and submit the report by Friday.",
lambda: f"Your train ticket for Saturday is booked. Show the QR code in the app at the gate. Details: {pick(GOOD_URLS_ACTIVE)}",
lambda: f"Thanks for your payment of {pick(AMTS)}. Your {pick(BRANDS)} subscription renews on the 1st of next month.",
lambda: f"Meeting moved to {pick(CLOCK)} in {pick(ROOMS)}. The agenda is attached to the calendar invite.",
lambda: f"本日14時から16時の間にお荷物をお届け予定です。不在の場合は不在票をご確認ください。",
lambda: f"明日の授業は通常通り{pick(CLOCK)}開始です。レポートの提出期限は金曜日です。教科書を忘れずに持ってきてください。",
lambda: f"ご予約ありがとうございます。明日{pick(CLOCK)}にご来院ください。変更はお電話でお願いします。",
lambda: f"認証コードは739201です。10分間有効です。このコードを他人に教えないでください。",
lambda: f"ご注文ありがとうございました。合計{pick(AMTS)}、発送は2営業日以内です。明細は公式アプリでご確認ください。",
lambda: f"Hi team, the report draft is ready for review. Comments welcome by {pick(DAYS)} afternoon, thanks! — {pick(NAMES)}",
lambda: f"Your library book is due back on {pick(DAYS)}. You can renew it once from your account page.",
lambda: f"Happy birthday, {pick(NAMES)}! Hope you have a great day. Let us celebrate on {pick(DAYS)}.",
]

# ---------------- TEST templates (family B: unseen phrasing) ----------------
SCAM_TEST = [
lambda: f"We could not complete your delivery because the address was incomplete. Update it here before the parcel is sent back: {pick(BAD_URLS_ACTIVE)}",
lambda: f"Notice: access to your {pick(BRANDS)} account is restricted until you re-verify. Tap the link and sign in to continue: {pick(BAD_URLS_ACTIVE)}",
lambda: f"You have been chosen for a loyalty reward worth {pick(AMTS)}. Confirm your card details so we can send it: {pick(BAD_URLS_ACTIVE)}",
lambda: f"Payment of {pick(AMTS)} is overdue. To stop service termination, settle the balance right away: {pick(BAD_URLS_ACTIVE)}",
lambda: f"Your card was charged {pick(AMTS)}. If this was not you, cancel the transaction immediately here: {pick(BAD_URLS_ACTIVE)}",
lambda: f"Earn easy income from your phone, {pick(AMTS)} weekly guaranteed. Registration closes soon: {pick(BAD_URLS_ACTIVE)}",
lambda: f"Dad, my wallet was stolen and I am stuck. Can you transfer {pick(AMTS)} to this account right now?",
lambda: f"荷物の保管期限が近づいています。住所の確認が取れない場合、返送されます。手続きはこちら：{pick(BAD_URLS_ACTIVE)}",
lambda: f"ご利用のアカウントで異常なログインを検知しました。安全のため、すぐにパスワードを変更してください：{pick(BAD_URLS_ACTIVE)}",
lambda: f"還付金{pick(AMTS)}のお知らせです。受け取りには口座情報の登録が必要です：{pick(BAD_URLS_ACTIVE)}",
lambda: f"Your mailbox will be closed within {pick(TIMES)} unless you confirm your login details: {pick(BAD_URLS_ACTIVE)}",
lambda: f"Investment opportunity: double your money in 30 days, risk free. Join the private group now: {pick(BAD_URLS_ACTIVE)}",
]
LEGIT_TEST = [
    lambda: f"[{pick(BRANDS)}] Your statement is available in the app and at {pick(GOOD_URLS_ACTIVE)}. We never ask for your password by message.",
    lambda: f"Tracking update: your parcel arrives {pick(DAYS)}. Follow it at {pick(GOOD_URLS_ACTIVE)} - no payment needed.",
    lambda: f"今月のご利用明細が確定しました。公式サイト {pick(GOOD_URLS_ACTIVE)} で内容をご確認いただけます。",
    lambda: f"Library notice: your reserved book is ready. Opening hours and details: {pick(GOOD_URLS_ACTIVE)}",
lambda: f"Delivery update: your package arrives {pick(DAYS)}. The driver will ring the bell; no payment is needed on arrival.",
lambda: f"[{pick(BRANDS)}] A new device signed in to your account. If this was you, no action is needed. Manage devices in the official app.",
lambda: f"Your appointment on {pick(DAYS)} at {pick(CLOCK)} is confirmed. Please arrive 10 minutes early and bring your insurance card.",
lambda: f"Hey {pick(NAMES)}, I left my umbrella at your place yesterday. Can I pick it up after school tomorrow?",
lambda: f"Order shipped: your {pick(BRANDS)} items are on the way and should arrive in 3 days. Tracking is in your account.",
lambda: f"Class update: the quiz moves to next {pick(DAYS)}. Chapter 5 exercises are homework for this week.",
lambda: f"Your one-time code is 615204, valid for 5 minutes. Staff will never ask you for this code.",
lambda: f"明日は雨の予報です。傘を持って、時間に余裕を持って登校してください。",
lambda: f"ご利用明細を更新しました。公式アプリからご確認ください。パスワードを聞くことはありません。",
lambda: f"週末の部活動は土曜{pick(CLOCK)}から体育館です。飲み物を持参してください。",
lambda: f"Thanks for visiting today. Your receipt total was {pick(AMTS)}. Points balance: {rng.randint(10,900)}.",
lambda: f"Reminder from the library: the book you reserved is ready for pickup at the front desk until {pick(DAYS)}.",
]

def build(templates, label, per):
    out = []
    for t in templates:
        seen = set()
        for _ in range(per * 3):
            s = t()
            if s in seen:
                continue
            seen.add(s)
            out.append({"text": s, "label": label})
            if len(seen) >= per:
                break
    return out

train = build(SCAM_TRAIN, "scam", 4) + build(LEGIT_TRAIN, "legit", 4)
BAD_URLS_ACTIVE = BAD_URLS_TEST
GOOD_URLS_ACTIVE = GOOD_URLS_TEST
test = build(SCAM_TEST, "scam", 4) + build(LEGIT_TEST, "legit", 4)
rng.shuffle(train); rng.shuffle(test)

root = pathlib.Path(__file__).resolve().parent.parent
js = ("// Generated by tools/gen_corpus.py — synthetic messages, see that file for provenance.\n"
f"const CORPUS_TRAIN = {json.dumps(train, ensure_ascii=False, indent=1)};\n"
f"const CORPUS_TEST = {json.dumps(test, ensure_ascii=False, indent=1)};\n"
"if (typeof module!== 'undefined') module.exports = { CORPUS_TRAIN, CORPUS_TEST};\n")
(root / "data.js").write_text(js, encoding="utf-8")
print(f"train={len(train)} (scam={sum(d['label']=='scam' for d in train)}) "
f"test={len(test)} (scam={sum(d['label']=='scam' for d in test)})")
