# Arabic Copy Guide

**Status**: Approved by the owner on 2026-12-09 with the eight changes listed under Decisions. Arabic copy may now be written from it.

**Written for**: whoever writes or reviews Arabic text in the product.

**Replaces**: the Writing section and the button "Do" rule of the design system, which require the
feminine imperative (احجزي، اختاري، قيّمي، ارفعي). Sources: brief sections 1 and 10, spec FR-007a, FR-007b, FR-007d.

## The goal

No sentence shows whether the reader is a woman or a man, and none names a person by a singular
role. Gender is never collected, so the interface never guesses it.

## Rules

1. **Buttons and links use the verbal noun, not the imperative.** «حجز جلسة»، not «احجز» or «احجزي».
2. **Sentences that speak to the reader use «يمكنك».** The unvowelled form is the same for any reader.
   Example: «يمكنك رفع الإيصال حتى الساعة 10:00 م».
3. **Asking for something uses the impersonal «يرجى» or a noun phrase.** «يرجى إدخال بريد إلكتروني صحيح»،
   not «أدخل» or «أدخلي».
4. **Results use the passive or a noun.** «تم الحفظ»، «تم رفع الإيصال»، not «حفظتَ» or «رفعتِ».
5. **Describe the booking, the session or the receipt, never the person.** Adjectives agree with the thing
   named: «حجز مؤكد»، «إيصال مرفوض»، «جلسة قادمة». Never «مسجَّل»/«مسجَّلة» for the reader; use «تم التسجيل».
6. **Reference the reader through their things:** «حسابك»، «ملفك»، and, inside sentences only, «عملاؤك». Do not use «أنت»،
   or singular role nouns for people («أخصائي»، «أخصائية»، «معالج»، «عميل»، «عميلة»).
7. **When a role noun is unavoidable, use the plural «المختصون».** Do not use a group noun such as
   «فريق الدعم النفسي»: the professionals are independent and Sakinah does not provide the sessions.
8. **Digits are Western (0 to 9)** in every sentence. Times, codes and handles sit in their own
   left-to-right span: «10:00 م»، «TH-7K3Q9»، «@handle».
9. **Money is written with «جنيه» after the amount:** «135 جنيه». The compact «ج.م» appears only inside the
   price entry field.
10. **Placeholders are role-neutral** and have English counterparts, for example «[سعر الجلسة]» and "[session price]".
11. **Tone:** calm, short, plain. One idea per sentence. No exclamation marks, no emoji, no pressure words.
12. **Never make a professional the subject of a sentence.** Rewrite with a noun or the passive:
    «يصلك الرابط بعد تأكيد الدفع»، «بانتظار تأكيد الإيصال»، «تم رفض الإيصال، والسبب: …».

## Patterns with examples

### Buttons and links (verbal nouns)

| Instead of | Write | English |
|------------|-------|---------|
| احجزي جلسة | حجز جلسة | Book a session |
| اختاري الموعد | اختيار الموعد | Choose a time |
| ارفعي الإيصال | رفع الإيصال | Upload the receipt |
| قيّمي الجلسة | تقييم الجلسة | Rate the session |
| سجّلي الدخول | تسجيل الدخول | Sign in |
| أنشئي حسابًا | إنشاء حساب | Create an account |
| إلغاء | إلغاء الحجز | Cancel the booking |
| متابعة / رجوع / حفظ / إغلاق / حذف | same words (already nouns) | Continue / Back / Save / Close / Delete |

### Navigation

| Area | Entry | English |
|------|-------|---------|
| Client | ملفك | Your profile |
| Client | حجز جلسة جديدة | Book a new session |
| Client | المفضلة | Favorites |
| Client | جلستك القادمة | Your next session |
| Client | سجل الحجوزات | Booking history |
| Professional | التقويم | Calendar |
| Professional (bar) | الحجوزات | Bookings |
| Professional (sidebar) | الحجوزات والإيصالات | Bookings and receipts |
| Professional | العملاء | Clients |
| Professional (More) | الملف المهني | Professional profile |
| Professional (More) | أوقات العمل | Working hours |
| Professional (More) | روابط الإحالة | Referral links |
| Professional (More) | العمولة والبيانات | Commission and statements |
| Professional (More) | الإعدادات والسياسات | Settings and policies |
| Professional (bar) | المزيد | More |

The sidebar says «العملاء». «عملاؤك» is used only inside sentences.

### Hints and field labels

| Use | Write |
|-----|-------|
| Password hint | كلمة المرور 8 أحرف على الأقل، وتحتوي على حروف وأرقام |
| Mobile hint | رقم موبايل مصري، مثل 01012345678 |
| Login field label | البريد الإلكتروني أو رقم الموبايل |
| Counter | 120 / 500 |

### Validation errors (shown under the field, after leaving it)

| Code | Write |
|------|-------|
| required | هذا الحقل مطلوب |
| email.invalid | يرجى إدخال بريد إلكتروني صحيح |
| mobile.invalid | يرجى إدخال رقم موبايل مصري صحيح من 11 رقمًا |
| loginIdentifier.invalid | يرجى إدخال بريد إلكتروني أو رقم موبايل صحيح |
| password.tooShort | كلمة المرور يجب ألا تقل عن 8 أحرف |
| password.needsLetterAndDigit | كلمة المرور تحتاج إلى حروف وأرقام معًا |

### Alerts and results

| Tone | Title | Text |
|------|-------|------|
| Success | تم الحفظ | تم حفظ التغييرات |
| Info | رابط الجلسة | يظهر رابط الجلسة بعد تأكيد الدفع |
| Warning | إجراء لا يمكن التراجع عنه | سيتم حذف الملف والبيانات الشخصية |
| Blocking, no dismiss | حسابك موقوف حتى السداد | مستحقات الشهر لم تسدد بعد. لا يمكنك فتح مواعيد ولا استقبال حجوزات جديدة. جلساتك المؤكدة ستتم كما هي. يمكنك سداد المستحقات من صفحة البيان |

### Status pills

| Status | Write | English |
|--------|-------|---------|
| awaiting | بانتظار الدفع | Awaiting payment |
| review | قيد المراجعة | Under review |
| confirmed | مؤكد | Confirmed |
| receipt mismatch | إيصال غير مطابق | Receipt does not match |
| expired | انتهت المهلة | Expired |
| cancelled | ملغي | Cancelled |
| completed | مكتمل | Completed |

A standalone pill agrees with the booking («حجز»), which is masculine, so these forms stand. Where a
sentence names the session («جلسة»), agree with it: «جلسة مؤكدة».

### Headings and empty states

| Use | Write |
|-----|-------|
| Directory title | المختصون المتاحون |
| Empty favorites | لا توجد عناصر في المفضلة. يمكنك إضافة مختصين من صفحة الدليل |
| Empty bookings | لا توجد حجوزات بعد |

### Language switcher

| Option | Label |
|--------|-------|
| Arabic | العربية |
| English | English |

Each language is named in its own language, in both directions.

## Decisions (2026-12-09)

1. Plural is «المختصون»; directory title «المختصون المتاحون». «فريق الدعم النفسي» is rejected.
2. «بيان» everywhere, never «كشف».
3. Blocking alert wording follows the design screens: «حسابك موقوف حتى السداد».
4. Rejected receipt status is «إيصال غير مطابق».
5. Rule 12 added: no professional as the subject of a sentence.
6. Sidebar entry for clients is «العملاء»; «عملاؤك» only inside sentences.
7. Empty favorites reads «يمكنك إضافة مختصين من صفحة الدليل».
8. Professional bottom bar says «الحجوزات»; the sidebar says «الحجوزات والإيصالات».
9. Approved as written, with no change requested: «يمكنك» in headings and sentences, masculine status words describing «حجز», and «موبايل» for the phone label.

10. Status pills are exactly seven: «بانتظار الدفع»، «قيد المراجعة»، «مؤكد»، «إيصال غير مطابق»، «انتهت المهلة»، «ملغي»، «مكتمل». «مكتمل» as the label of a full day and «إجازة» belong to the week strip, not to the pill. (Expired changed from «منتهي» to match the design screens.)

## What happens after approval

The approved examples become the first entries in `messages/ar.json`. A rule in this guide that you change
is also changed in spec FR-007a, FR-007d, so the rule and the copy stay in step.
