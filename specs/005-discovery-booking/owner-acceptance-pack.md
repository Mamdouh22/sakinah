# Slice 005 owner acceptance pack — T064/T065

**Partial owner acceptance recorded, 31 December 2026. Slice 005 is technically complete and migrated, not release-ready.** C is approved in principle subject to legal and final visual review; P/R are explicitly deferred legal/release blockers; S's proposed implementation order is accepted. Booking stays disabled. This decision record changes no source copy, policy, settings or feature and authorises no production access, tests, deployment or next-slice work.

## Recorded owner decisions

| ID | Owner decision, 31 December 2026 | Remaining limits |
|---|---|---|
| C — T064 copy | **Approved in principle:** the reviewed routine Arabic/English copy, “with the suggested refund wording clarification,” subject to legal and final visual review. | Conditional copy acceptance only. The owner has not supplied an exact replacement bilingual refund sentence; no final legal wording or source-string edit is inferred. Existing DRAFT/مسودة markers remain. |
| P — T064 consent/privacy **[LEGAL REVIEW]** | **Explicitly deferred as a legal/release blocker.** | No final processing-purpose, consent, privacy-notice or account-terms wording is approved. The exact current placeholders below remain unapproved for release; legal/professional review is outstanding. |
| R — T064 retention/deletion **[LEGAL REVIEW]** | **Explicitly deferred as a legal/release blocker.** | No retention period, starting event, disposal method, exception or new deletion promise is adopted. All six rows below remain unresolved; recommendations are not policy. |
| S — T065 release-work disposition | **Accepted:** the proposed implementation order below. | Order/review disposition only. No implementation dates, execution, production access, deployment or booking enablement are authorised. Future policy decisions remain with their owning slices. |

**Refund clarification boundary:** the owner's acceptance of the suggested clarification is recorded in principle, not converted into an invented Arabic/English replacement or a new refund rule. `reservation.floor` below remains the exact existing draft. Final wording still needs legal/professional review; the mandatory refund business rules remain unchanged.

**Already decided; no new vote requested:** no client gender; optional public professional gender with `male`/`female` values; two independent booking acceptances; guest-first optional signup and verified attachment; mandatory full-refund cases; professional-authored policy text shown unchanged with language fallback; Arabic default; Cairo time; existing seven-day unconfirmed-account cleanup. Only wording and genuinely unresolved rules need acceptance here.

## Exact consent, refund and timing copy — C/P

Verbatim strings from [Arabic](../../messages/ar.json) and [English](../../messages/en.json), at `1c85e1c`. The message key identifies the source. DRAFT markers and placeholders are intentionally unchanged. **[LEGAL/PROFESSIONAL REVIEW]** applies to consent and refund-floor wording; refund business rules are already decided in [brief §7](../../brief.md).

| Message key | Arabic - exact source | English - exact source |
|---|---|---|
| `reservation.policyTick` | مسودة: قرأت سياسة الإلغاء والاسترداد والحد الأدنى الإلزامي للاسترداد وأوافق عليها. | DRAFT: I have read and accept the cancellation and refund policy and mandatory refund floor. |
| `reservation.consentTick` | مسودة: أوافق بشكل مستقل على معالجة بياناتي الشخصية لهذا الحجز. | DRAFT: I separately consent to processing my personal data for this reservation. |
| `reservation.consentText` | مسودة — بانتظار المراجعة المهنية والقانونية وموافقة المالك: تتم معالجة البيانات الشخصية لترتيب هذا الحجز. مدد الاحتفاظ وقواعد الحذف بانتظار الاعتماد. هذا النص غير معتمد للاستخدام الفعلي. | DRAFT - pending professional/legal and owner review: personal data is processed to arrange this reservation. Retention periods and deletion rules are awaiting approval. This wording is not approved for production. |
| `reservation.floor` | مسودة: الاسترداد الكامل إلزامي عند إلغاء مقدم الجلسة، أو بدء الجلسة دون تأكيد الدفع، أو تعذر حل رفض الإيصال قبل الجلسة، أو تعطل الجلسة بسبب خلل من سكينة. مقدم الجلسة يحول المبلغ المسترد؛ سكينة لا تحتفظ بالأموال. | DRAFT: A full refund applies if the professional cancels, the session starts without confirmed payment, a rejected receipt cannot be resolved before the session, or a Sakinah failure prevents the session. The professional transfers the refund; Sakinah does not hold the money. |
| `discovery.shortNotice` | موعد قريب: عند إنشاء حجز، ينتهي وقت رفع الإيصال بانتهاء المهلة المحددة أو قبل الجلسة بساعة، أيهما أقرب. | Short notice: receipt upload is due by the earlier of the configured hold deadline and one hour before the session, if a reservation is made. |
| `discovery.standardNotice` | عند إنشاء حجز، ينتهي وقت رفع الإيصال بانتهاء المهلة المحددة أو قبل الجلسة باثنتي عشرة ساعة، أيهما أقرب. | Receipt upload is due by the earlier of the configured hold deadline and twelve hours before the session, if a reservation is made. |
| `discovery.selectionOnly` | مسودة: اختيار الموعد لا يحجزه. يتم حجزه بعد إرسال بيانات الحجز والموافقتين المستقلتين. | DRAFT: Selecting a time does not hold it. It is held after submitting the reservation details and both independent acceptances. |

The picker timing text describes the upload cutoff, not a promise that payment is confirmed. The already-decided 60-minute short-notice review warning and refund outcome belong in Slice 006's payment flow; no new payment wording is invented here. A professional's own cancellation/refund policy is entered by that professional, so there is no single existing policy text to approve in this pack.

## Existing linked terms/privacy pages — P

**[LEGAL REVIEW] No complete privacy notice or account terms text currently exists in these pages.** Both display the same placeholder. The signup acceptance links to them; accepting this pack must not be treated as supplying their missing content. The tags in the acceptance string are existing link placeholders.

| Message key | Arabic - exact source | English - exact source |
|---|---|---|
| `auth.acceptTerms` | الموافقة على &lt;terms&gt;الشروط&lt;/terms&gt; و&lt;privacy&gt;سياسة الخصوصية&lt;/privacy&gt; | I accept the &lt;terms&gt;terms&lt;/terms&gt; and the &lt;privacy&gt;privacy policy&lt;/privacy&gt; |
| `validation.terms.required` | يرجى الموافقة على الشروط وسياسة الخصوصية للمتابعة | Please accept the terms and privacy policy to continue |
| `auth.legal.termsTitle` | الشروط | Terms |
| `auth.legal.privacyTitle` | سياسة الخصوصية | Privacy policy |
| `auth.legal.placeholder` | سيتم نشر النص هنا قريبًا. | The text will be published here soon. |
| `auth.legal.back` | رجوع | Back |

Sources: [terms page](../../src/app/[locale]/(auth)/terms/page.tsx), [privacy page](../../src/app/[locale]/(auth)/privacy/page.tsx), [booking consent configuration](../../src/lib/booking/context.ts). Current consent version is `DRAFT-consent-1`; floor versions are `DRAFT-floor-1-ar` / `DRAFT-floor-1-en`; consent approval is false and production readiness is false.

## Retention/deletion decisions still missing — R

**R is explicitly deferred.** All rows still require owner approval with legal review; none supplies a retention period or final legal wording. The recommendations below remain proposals for later decision, with implementation left to the owning work. “Delete account” must not silently mean “delete all related evidence.”

| Data / scope | Still to decide | Recommendation for review, not adopted policy |
|---|---|---|
| Booking contact data, booking history, accepted policy/consent evidence | Purpose and duration after completion/cancellation/expiry; starting event; which fields remain identifiable; justified dispute/record exceptions. | Separate service/contact needs from the minimum evidence needed for a dispute. Specify what is deleted versus anonymised and who can access any retained record. |
| Optional booking notes | Necessary purpose, access and separate retention/deletion trigger; handling potentially sensitive health information. | Keep notes optional and private to the owning professional as already required. Review their purpose and retention separately from basic scheduling data; avoid unnecessary collection. The 500-character limit is not a retention rule. |
| Receipts and professional ID/application documents | Separate periods and triggers for payment proof, identity checks and application outcomes; treatment after account deletion. | Review each document class separately. Preserve the existing unconfirmed-account seven-day cleanup rule; it does not define retention for confirmed users' documents or receipts. Receipt handling belongs to 006; document handling already has its own onboarding rules. |
| Attempts, continuation records and access-context hashes | Cleanup after abandoned/completed selections, signup returns and security incidents; relationship to retained booking evidence. | Choose an operational retention window and evidence exception explicitly. Link/token expiry is not a decision to erase the associated records. Respect exact booking/account relationships. |
| Account deletion and retained relationships | What is removed/anonymised after an eligible deletion request; how retained bookings and consent records relate to the former account; any justified exceptions. | Preserve the existing upcoming-session block and password/confirmation requirement. Reconcile any approved deletion policy with the database's restrictive booking/account references before building it; do not promise immediate deletion or cascade away history. Rejected professional accounts are already kept for reapplication, with no new retention duration supplied here. |
| Backups and secondary copies | Retention/access/disposal for the private production recovery archive and future backups; how approved deletions are handled after restoration; any copies in logs/exports. | Include backups in the same approved schedule and recovery procedure; avoid promising that deleting a live row instantly erases backups. Keep the current recovery archive intact pending an explicit owner decision. No archive is deleted by this review. |

Authority: [brief §§7,12,15](../../brief.md), [booking data model](data-model.md), [spec Q7 / FR-018](spec.md), [constitution privacy and governance](../../.specify/memory/constitution.md). Legal review must address the hosting-abroad issue already flagged in the brief; this pack makes no statement about statutory compliance or mandatory periods.

## Settings, Slice 006 and later release blockers — S

**Owner-accepted order (S):** settle C/P/R → schedule real settings/profile editors → complete the combined 006 booking journey → resolve owning-slice policy conflicts before those behaviours ship → perform a separately approved release review. Work can be planned independently; accepting the order starts none of it. C remains conditional and P/R are deferred, so the release prerequisites have not been cleared.

| When / owner of work | Still required before the relevant release | Recommendation |
|---|---|---|
| Real settings/profile editors — separate scheduled work | Real professional-authored content and booking settings; changes use the shared professional lock and update terms revision in the same transaction. Missing settings continue to refuse booking. | Let professionals supply their actual prices/policies; never fill gaps with invented defaults. Copy approval does not approve invented settings or an editor implementation. |
| Slice 006 — separate approval | Payment/receipt upload and review, expiry/escalation, confirmation/link access, status/tracking and client/professional booking-created notifications including the guest reference. | Release only when the combined journey works; 005's held summary is not a completed payment service. Review consent/notice placement and refund wording with the legal/professional reviewers. |
| Policy at owning-slice planning | Suspension treatment beyond protected confirmed entitlement; internal force-confirm versus professional-confirmed commission; inconsistent day-8/day-3 billing wording; general reversal versus late-cancellation commission exception. | Preserve confirmed sessions. Reconcile the old day-8 wording against the already-confirmed day-3 ladder, and general reversal wording against the documented late exception; do not present the decided rules as fresh choices. Explicitly resolve remaining ambiguity in `brief.md`/`commission.md` before implementation. **[LEGAL/PROFESSIONAL; ACCOUNTANT WHERE RELEVANT]** Review binding suspension/refund/commission terms with the appropriate reviewer. |
| Final release — separate approval | Approved copy/legal documents and retention/deletion rules, real settings, complete dependent flows, and actual owner acceptance of applicable screens. | Keep booking disabled until prerequisites are satisfied. T064/T065 acceptance is not deployment or production-enable permission. |

## Retained visual review material — C

Local captures only; no browser or tests were run for this pack. Each cell links to the existing picker and reservation form. Picker filenames record the **starting** language, and the capture follows a language switch; the mapping here uses the language actually shown.

**Remaining owner review:** no completed cell-by-cell owner visual sign-off was identified in the partial acceptance. Final review remains outstanding for Arabic and English at 360/768/1280 across the applicable directory, public profile, picker, reservation/summary and account-return journeys. The owner's routine-copy review is acknowledged; it does not establish which visual cells have been accepted. No screenshot inspection or automated pass is counted as owner sign-off.

| Actual language | 360px | 768px | 1280px |
|---|---|---|---|
| Arabic | [Picker](../../.test-runs/slice005-review/picker-en-360.png) / [Form](../../.test-runs/slice005-review/reservation-ar-360.png) | [Picker](../../.test-runs/slice005-review/picker-en-768.png) / [Form](../../.test-runs/slice005-review/reservation-ar-768.png) | [Picker](../../.test-runs/slice005-review/picker-en-1280.png) / [Form](../../.test-runs/slice005-review/reservation-ar-1280.png) |
| English | [Picker](../../.test-runs/slice005-review/picker-ar-360.png) / [Form](../../.test-runs/slice005-review/reservation-en-360.png) | [Picker](../../.test-runs/slice005-review/picker-ar-768.png) / [Form](../../.test-runs/slice005-review/reservation-en-768.png) | [Picker](../../.test-runs/slice005-review/picker-ar-1280.png) / [Form](../../.test-runs/slice005-review/reservation-en-1280.png) |

These captures cover picker/form only. Broader directory/profile/account-flow matrix evidence is recorded in [tasks.md](tasks.md); passing tests are not owner visual approval of screens not shown here.

## Remaining exact copy — C

The expandable inventory, together with the main copy table, covers **all 93 bilingual message pairs added/changed by Slice 005**, compared with pre-implementation commit `d6cd297`; two pairs are gallery-only currency examples, clearly separated below. Reviewed routine copy is accepted in principle under C; legal wording and final visual acceptance remain outstanding, including for strings without a literal DRAFT prefix. Shared legal context and pre-existing provisional specialty names are included separately. Message placeholders such as `{count}`, `{status}` and `{time}` are copied literally, not proposed client text. No source strings were edited.

<details>
<summary>Discovery, profile and picker (40 pairs)</summary>

| Message key | Arabic - exact source | English - exact source |
|---|---|---|
| `discovery.title` | البحث عن مختص | Find a professional |
| `discovery.intro` | ملفات مهنية عامة ومواعيد لجلسات أونلاين، دون الحاجة إلى حساب. | Browse public profiles and choose an online session. No account needed. |
| `discovery.search` | البحث بالاسم أو التخصص | Search by name or specialty |
| `discovery.role` | الدور المهني | Professional role |
| `discovery.specialty` | التخصص | Specialty |
| `discovery.gender` | جنس المختص | Professional gender |
| `discovery.male` | ذكر | Male |
| `discovery.female` | أنثى | Female |
| `discovery.all` | الكل | All |
| `discovery.therapist` | أخصائي نفسي | Therapist |
| `discovery.psychiatrist` | طبيب نفسي | Psychiatrist |
| `discovery.individual` | جلسة فردية | Individual session |
| `discovery.couple` | جلسة للأزواج | Couple session |
| `discovery.currency` | جنيه | EGP |
| `discovery.experience` | سنوات الخبرة: {count} | Experience: {count} years |
| `discovery.results` | النتائج: {count} | Results: {count} |
| `discovery.profile` | عرض الملف المهني | View profile |
| `discovery.empty` | لا توجد نتائج مطابقة. يمكن تغيير عوامل التصفية. | No matching professionals. You can change the filters. |
| `discovery.reset` | عرض الكل | Show all |
| `discovery.noReviews` | لا توجد تقييمات بعد | No reviews yet |
| `discovery.bio` | نبذة | About |
| `discovery.online` | جلسة أونلاين | Online session |
| `discovery.chooseTime` | اختيار موعد | Choose a time |
| `discovery.cairo` | المواعيد بتوقيت القاهرة | Times shown in Cairo time |
| `discovery.prev` | الأسبوع السابق | Previous week |
| `discovery.next` | الأسبوع التالي | Next week |
| `discovery.noTimes` | لا مواعيد | No times |
| `discovery.today` | اليوم | Today |
| `discovery.times` | المواعيد: {count} | Times: {count} |
| `discovery.week` | اختيار يوم | Choose a day |
| `discovery.sessionType` | نوع الجلسة | Session type |
| `discovery.availableTimes` | المواعيد المتاحة | Available times |
| `discovery.settingsMissing` | المواعيد غير متاحة للحجز حتى اكتمال إعدادات الجلسات. | Bookable times are unavailable while session settings are incomplete. |
| `discovery.unavailable` | هذا الملف أو الموعد غير متاح. | This profile or time is unavailable. |
| `discovery.emptySlots` | لا توجد مواعيد متاحة للحجز في هذا اليوم. يمكن اختيار يوم أو أسبوع آخر. | No bookable times on this day. You can choose another day or week. |
| `discovery.selection` | الجلسة المختارة | Selected session |
| `discovery.duration` | {count} دقيقة | {count} minutes |
| `discovery.noSelection` | اختيار يوم ووقت لعرض تفاصيل الجلسة. | Choose a day and time to see the session details. |
| `discovery.error` | تعذر تحميل الملفات والمواعيد. يمكن المحاولة مجددًا. | Discovery could not load. Please try again. |
| `discovery.retry` | إعادة المحاولة | Try again |

</details>

<details>
<summary>Reservation form, labels and summary (18 pairs)</summary>

| Message key | Arabic - exact source | English - exact source |
|---|---|---|
| `reservation.title` | مسودة: بيانات الحجز | DRAFT: Reservation details |
| `reservation.summary` | مسودة: ملخص الحجز | DRAFT: Reservation summary |
| `reservation.intro` | مسودة: بيانات التواصل مطلوبة لهذا الحجز. الملاحظات اختيارية وخاصة بمقدم الجلسة. | DRAFT: Contact details are required for this reservation. Notes are optional and private to the session professional. |
| `reservation.name` | الاسم الكامل | Full name |
| `reservation.mobile` | رقم الموبايل | Mobile number |
| `reservation.email` | البريد الإلكتروني | Email address |
| `reservation.notes` | ملاحظات (اختياري، حتى 500 حرف) | Notes (optional, up to 500 characters) |
| `reservation.policy` | مسودة: سياسة الإلغاء والاسترداد | DRAFT: Cancellation and refund policy |
| `reservation.submit` | مسودة: حجز هذه الجلسة | DRAFT: Reserve this session |
| `reservation.continue` | مسودة: متابعة الحجز | DRAFT: Continue to reservation |
| `reservation.pending` | مسودة: جارٍ التنفيذ… | DRAFT: Please wait... |
| `reservation.reference` | مسودة: كود الحجز | DRAFT: Booking reference |
| `reservation.cutoff` | مسودة: آخر موعد لرفع الإيصال | DRAFT: Receipt upload cutoff |
| `reservation.estimatedCutoff` | مسودة: الموعد المتوقع لإغلاق رفع الإيصال | DRAFT: Estimated receipt upload cutoff |
| `reservation.held` | مسودة: تم حجز الموعد بانتظار الدفع. الدفع غير مؤكد. | DRAFT: Reserved, awaiting payment. Payment is not confirmed. |
| `reservation.savedState` | مسودة: حالة الحجز المحفوظة: {status} | DRAFT: Saved reservation status: {status} |
| `reservation.invalid` | مسودة: يرجى مراجعة الحقول المحددة. | DRAFT: Please review the marked fields. |
| `reservation.remaining` | مسودة: الوقت المتبقي حتى آخر موعد للرفع: {time} | DRAFT: Time remaining before the upload cutoff: {time} |

</details>

<details>
<summary>Guest account bridge and confirmation return (11 pairs)</summary>

| Message key | Arabic - exact source | English - exact source |
|---|---|---|
| `auth.bookingNeutral` | إذا كان تأكيد البريد مطلوبًا، فسيتم إرسال رابط. يمكن أيضًا تسجيل الدخول والعودة. يظل الحجز كضيف متاحًا. | If confirmation is needed, a link will be sent. You can also sign in and return. Your guest reservation remains available. |
| `auth.bookingReturn` | العودة إلى هذا الحجز | Return to this reservation |
| `bookingAuth.title` | المتابعة بحساب | Continue with an account |
| `bookingAuth.optional` | الحساب اختياري. يظل الحجز كضيف متاحًا. | An account is optional. The guest reservation stays available. |
| `bookingAuth.options` | خيارات الحساب (اختياري) | Account options (optional) |
| `bookingAuth.signIn` | تسجيل الدخول والعودة | Sign in and return |
| `bookingAuth.signUp` | إنشاء حساب (اختياري) | Create an account (optional) |
| `bookingAuth.guest` | العودة إلى الحجز كضيف | Return to the guest reservation |
| `bookingAuth.attach` | ربط هذا الحجز بحسابي | Attach this reservation to my account |
| `bookingAuth.returnSelection` | العودة إلى الموعد المحدد | Return to this selected time |
| `bookingAuth.refused` | هذه المتابعة غير متاحة لهذا الحساب. الحجز الأصلي كضيف لم يتغير. | This continuation is unavailable for this account. The original guest reservation is unchanged. |

</details>

<details>
<summary>Booking validation and refusal messages (15 pairs)</summary>

| Message key | Arabic - exact source | English - exact source |
|---|---|---|
| `validation.booking.sessionType` | مسودة: يرجى اختيار جلسة فردية أو زوجية | DRAFT: Choose individual or couple session |
| `validation.booking.notesTooLong` | مسودة: يجب ألا تتجاوز الملاحظات 500 حرف | DRAFT: Notes must be 500 characters or fewer |
| `validation.booking.policyRequired` | مسودة: يرجى الموافقة على سياسة الإلغاء والاسترداد الخاصة بالمختص للمتابعة | DRAFT: Accept the professional's cancellation and refund policy to continue |
| `validation.booking.consentRequired` | مسودة: الموافقة المنفصلة بشأن البيانات مطلوبة للمتابعة | DRAFT: Separate data-processing consent is required to continue |
| `validation.booking.referenceInvalid` | مسودة: يرجى إدخال مرجع حجز صحيح | DRAFT: Enter a valid booking reference |
| `validation.booking.linkInvalid` | مسودة: يرجى إدخال رابط جلسة HTTPS صحيح | DRAFT: Enter a valid HTTPS session link |
| `validation.booking.priceInvalid` | مسودة: يرجى إدخال سعر صحيح بالجنيه المصري من 50 إلى 5000 | DRAFT: Enter a whole-EGP price from 50 to 5000 |
| `validation.booking.holdHoursInvalid` | مسودة: يرجى إدخال عدد صحيح من 1 إلى 72 ساعة للمهلة | DRAFT: Enter a whole number of hold hours from 1 to 72 |
| `validation.booking.settingsMissing` | مسودة: إعدادات الحجز غير مكتملة | DRAFT: Booking settings are incomplete |
| `validation.booking.termsChanged` | مسودة: تغيرت شروط الحجز. يرجى مراجعتها والموافقة عليها مجددًا | DRAFT: The booking terms changed. Review and accept them again |
| `validation.booking.unavailable` | مسودة: لم يعد هذا الموعد متاحًا | DRAFT: This time is no longer available |
| `validation.booking.stale` | مسودة: تغير هذا الحجز. يرجى تحديث الصفحة والمحاولة مجددًا | DRAFT: This booking changed. Refresh and try again |
| `validation.booking.authority` | مسودة: هذا الإجراء على الحجز غير مصرح به | DRAFT: This booking action is not authorised |
| `validation.booking.replayConflict` | مسودة: هذه البيانات تختلف عن الحجز المحفوظ | DRAFT: These details differ from the saved reservation |
| `validation.booking.retryable` | مسودة: يجري تحديث هذا الموعد. يرجى المحاولة مجددًا | DRAFT: This time is being updated. Please try again |

</details>

<details>
<summary>Gallery currency examples - reference only, not a new product decision (2 pairs)</summary>

| Message key | Arabic - exact source | English - exact source |
|---|---|---|
| `gallery.sample.currencyLabel` | جنيه | EGP |
| `gallery.sample.currencyCompactLabel` | ج.م | EGP |

</details>

<details>
<summary>Shared provisional specialty labels (8 pairs, existing content)</summary>

These are reused from onboarding and the provisional list in brief section 6. Include them in content/professional review before launch; the fixed-list design is already decided. No new specialty or professional role is enabled by this pack.

| Message key | Arabic - exact source | English - exact source |
|---|---|---|
| `specialties.individual_therapy` | علاج نفسي فردي | Individual therapy |
| `specialties.couples_therapy` | علاج نفسي للأزواج | Couples therapy |
| `specialties.family_therapy` | علاج أسري | Family therapy |
| `specialties.child_adolescent_therapy` | علاج نفسي للأطفال والمراهقين | Child &amp; adolescent therapy |
| `specialties.addiction_treatment` | علاج الإدمان | Addiction treatment |
| `specialties.trauma_ptsd` | علاج الصدمات | Trauma &amp; PTSD |
| `specialties.anxiety_depression` | القلق والاكتئاب | Anxiety &amp; depression |
| `specialties.career_life_coaching` | التدريب الحياتي والمهني | Career &amp; life coaching |

</details>

## Closeout and stop

**Slice 005 is technically complete and migrated, not release-ready.** T064 remains partially accepted with P/R and final visual review outstanding. T065's implementation-order/review disposition is recorded as accepted; the actual settings, 006 and later release work remain separate. Booking and consent release approval remain false. No source-copy change, new legal text, retention period, production access, tests or Slice 006 implementation occurred in recording this decision. Commit/push documentation only, then stop as instructed.
