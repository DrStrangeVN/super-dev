# App Store & Google Play Pre-Submission Compliance Playbook (2026–2027)

> **Tổng hợp & chuẩn hoá vào hệ thống `super-dev` / `super-os`** từ dữ liệu thực chiến trên X (2026) và 10 open-source repo hàng đầu về App Store & Google Play preflight (`mjmirza/app-store-compliance`, `RevylAI/greenlight`, `truongduy2611/app-store-preflight-skills`, `dursunyartasi/app-store-review-playbook`, `furkancingoz/app-store-review-skill`, `egg3552/StoreVet`, `namedtoaster/The-Last-Mile`, `ilan-uzan/app-store-preflight`, `rahimdev4/app-store-audit-skill`, `Nikolai-Iakubovskii/app-paywall-pilot`).
> **Snapshot kiểm chứng:** `2026-12-16` · Áp dụng cho **SwiftUI / Xcode (iOS & macOS), Kotlin / Gradle (Android), React Native / Expo, Flutter, Capacitor, Tauri Mobile**.

---

## 0. Nguyên tắc cốt lõi — Hai nửa của trạng thái "Đủ chuẩn nộp Store"

Một bản scan code ra `CLEAR` **không đồng nghĩa** với việc Apple hoặc Google sẽ duyệt (Apple xét ~7.77 triệu lượt nộp/năm và từ chối ~1.93 triệu — gần **1 trong 4 bản nộp**). Mọi đợt phát hành phải qua đủ **2 nửa độc lập**:

| Nửa | Kiểm tra cái gì | Công cụ chứng minh |
|---|---|---|
| **Nửa 1 — Quét tĩnh tự động (Automated Gate)** | `Info.plist`, `PrivacyInfo.xcprivacy`, `AndroidManifest.xml`, `build.gradle(.kts)`, `targetSdk`, Play Billing v8+, `AD_ID`, quyền nhạy cảm, `localhost`/test keys/placeholder, `Restore Purchases`, `Sign in with Apple`, AI consent, thin wrapper, secret leaks | `super-dev-store-check <repo>` + `super-sec-audit <repo> --fail-on-high` + vendored `engines/app-store-compliance/hooks/app-store-compliance-guard.sh` (+ `greenlight` cho IPA/APK/AAB) |
| **Nửa 2 — Kiểm chứng thiết bị thật & Console (Human Readiness)** | Tài khoản demo đăng nhập thật (tắt 2FA), backend production đang sống có dữ liệu mới, privacy labels / Data Safety khớp 100% runtime + mọi SDK, xóa tài khoản thật trên máy thật, IAP sandbox, screenshot đúng build trên mọi cỡ máy, video quay màn hình thật đính kèm Review Notes | File `.app-review-readiness.json` ngay tại root app (khởi tạo bằng `super-dev-store-check <repo> --init-readiness`) |

> **Hai kiểm tra chặn >60% lỗi từ chối trên cả 2 store (làm đầu tiên):**
> 1. **Demo account đăng nhập thật vào backend production đang sống** (không bật 2FA/OTP, social login hoạt động trên bản ký Play/TestFlight, dữ liệu mẫu không bị hết hạn).
> 2. **Khai báo Privacy (Apple Privacy Labels + Google Data Safety) khớp chính xác hành vi runtime thực tế của app VÀ mọi SDK bên thứ 3** (Firebase, Sentry, RevenueCat, AdMob, PostHog, Meta SDK…).

---

## 1. Bảng Deadline & Luật Bắt Buộc 2026–2027 (Cần đối chiếu trước mỗi lần release)

### 1.1 Apple App Store (iOS / iPadOS / macOS / watchOS / tvOS)

| Mốc hiệu lực | Phạm vi | Yêu cầu bắt buộc | Cách kiểm tra |
|---|---|---|---|
| **Đang hiệu lực** (từ 28/04/2026) | Toàn cầu | Build bằng **Xcode 26 & iOS/iPadOS/watchOS/tvOS 26 SDK** trở lên; minimum deployment target **>= iOS 13**. | Kiểm tra `IPHONEOS_DEPLOYMENT_TARGET` và Xcode version. |
| **Đang hiệu lực** (từ 18/06/2026) | **Việt Nam** & Úc | App phát hành tại Việt Nam bắt buộc khai báo **phân loại độ tuổi riêng theo Nghị định 147/2024/NĐ-CP Điều 38** trên App Store Connect (Úc bỏ mốc 15+, chuyển sang 16+). Dải tuổi Apple mới là **4+, 9+, 13+, 16+, 18+** (bỏ 12+). | Kiểm tra lại Age Rating theo từng storefront trong App Store Connect. |
| **Đang hiệu lực** (từ 09/2026 & 11/2026) | Toàn cầu | Bắt buộc trả lời câu hỏi **Social Media Capability** (09/2026) và **Shared Location** (16/11/2026) trong Age Rating Questionnaire. | Hoàn tất toàn bộ câu hỏi mới trước khi nộp bản mới. |
| **Đang hiệu lực** (từ 16/09/2026) | Toàn cầu | **Multiseat Purchases bật MẶC ĐỊNH** cho auto-renewable subscriptions (Volume/Group Purchases). Nếu app tính quyền cho 1 người dùng mà để mặc định bật sẽ hỏng logic entitlement & tăng refund. | Vào từng subscription trong App Store Connect chọn rõ: Allow / Limit / Disable. |
| **Đang hiệu lực** (từ 16/10/2026) | Toàn cầu | **Guideline 2.5.19**: Cấm tuyệt đối tính năng ẩn, dormant, hoặc remote feature flag bật chức năng mà App Review chưa thấy — vi phạm có thể bị gỡ app & **khóa tài khoản**. | Xóa bỏ hoàn toàn dead/hidden flags; mô tả mọi nhánh trong Review Notes. |
| **Đang hiệu lực** (từ 16/10/2026) | Toàn cầu | **Guideline 2.3.14**: Creative assets (product header, search art, screenshots) không được chứa giá, giảm giá, cam kết không kiểm chứng được, hoặc nhắc tới app khác. | Soát toàn bộ screenshot/preview text trước khi upload. |
| **Đang hiệu lực** (từ 11/2025 & 04/2026) | Toàn cầu | **Guideline 5.1.2(i)**: Bắt buộc hiện modal xin đồng ý **ghi rõ tên nhà cung cấp AI & loại dữ liệu** trước khi gửi dữ liệu cá nhân sang AI bên thứ 3. **Guideline 5.6**: Chặn paywall downsell giảm giá ngay khi user đóng paywall chính & đồng hồ đếm ngược FOMO giả. | Audit flow gọi LLM API + toàn bộ paywall funnel. |
| **01/02/2027** | macOS (ngoài MAS) | **Developer ID Sub-CA gốc hết hạn** — chứng chỉ cũ ngừng hoạt động. Phải cấp lại từ **Developer ID Certification Authority (G2)** và ký/notarize lại bằng `notarytool` + `stapler`. | Chạy `codesign -dvvv` kiểm tra chuỗi chứng chỉ G2. |
| **31/01/2027** | Trung Quốc (Mainland) | Bắt buộc khai báo AI-Generated/Synthetic Content & Security Assessment (hoặc chọn No nếu không dùng/geoblock) trên App Compliance. | Kiểm tra trang App Compliance nếu bật storefront CN. |
| **04/2027** | Toàn cầu | Bắt buộc build bằng **Xcode 27 & iOS/iPadOS/watchOS/tvOS/visionOS 27 SDK**. Bỏ class `ImageCreator` (dùng `ImagePlaygroundViewController` / `imagePlaygroundSheet`). **On-Demand Resources** ngừng nhận cho app mới từ đầu 2027. | Nâng cấp SDK & kiểm tra deprecation warnings. |
| **04/2027** | Toàn cầu (iPhone Duo) | **iPhone Duo screenshots** bắt buộc cho mọi app dùng iOS 27.1 SDK+. Layout phải dùng size classes & scene bounds (cấm hardcode màn hình / `userInterfaceIdiom`), tránh vùng camera & nếp gấp, toolbar item phải có cả icon + title. | Test đủ 3 tư thế trên Duo Simulator (outer / inner open / half-folded). |

### 1.2 Google Play Store (Android)

| Mốc hiệu lực | Phạm vi | Yêu cầu bắt buộc | Cách kiểm tra |
|---|---|---|---|
| **Đang hiệu lực** (từ 31/08/2026, hết gia hạn 01/11/2026) | Toàn cầu | **`targetSdkVersion >= 36` (Android 16)** cho mọi app mới & bản cập nhật (Wear OS / Automotive >= 35; TV / XR >= 34). | Quét `build.gradle(.kts)` qua `super-dev-store-check`. |
| **Đang hiệu lực** (từ 31/08/2026, hết gia hạn 01/11/2026) | Toàn cầu | **Play Billing Library >= 8** bắt buộc để xuất bản bản mới/update (mọi app đang live phải lên v8 trước 31/08/2027). | Kiểm tra dependency `com.android.billingclient:billing` >= `8.x`. |
| **Đang hiệu lực** | Toàn cầu | **16 KB memory page size** cho toàn bộ thư viện native `.so` (Android 15/16+). | Kiểm tra alignment `.so` trong AAB (`zipalign` / Play Bundle Explorer). |
| **Đang hiệu lực** (từ 03/08/2026) | Toàn cầu | **Google không còn chịu chargeback**: dev chịu tiền hoàn + phí thẻ. Bắt buộc xử lý RTDN `PendingRefundReviewNotification` và phản hồi qua Review Refund API trong vòng **24h**. | Kiểm tra backend webhook / RevenueCat RTDN. |
| **Đang hiệu lực** | TK cá nhân sau 13/11/2023 | Bắt buộc **Closed Testing với >= 12 testers opt-in liên tục 14 ngày** trước khi xin quyền mở Production (TK Organization hoặc TK cá nhân trước 13/11/2023 được miễn). | Upload AAB đầu tiên lên Internal/Closed ngay **Ngày 1**. |
| **Đang hiệu lực** (từ 30/09/2026) & **01/2027** | BR/ID/SG/TH -> Toàn cầu | **Android Developer Verification** (xác minh danh tính + đăng ký package name trong Play Console). App Tài chính, Y tế, VPN, Chính phủ bắt buộc **Organization Account + D-U-N-S**. Toàn cầu mở từ **01/2027**. | Kiểm tra tab Identity & package registration trong Play Console. |
| **27/01/2027** | Toàn cầu | Cấm dùng `READ_CALL_LOG` cho xác minh cuộc gọi; gói subscription giảm giá theo điều kiện (VD sinh viên) phải công bố tiêu chí, cách xác minh & giá sau ưu đãi ngay trên paywall. | Rà soát `AndroidManifest.xml` và copy màn hình paywall. |
| **02/2027** | Toàn cầu | App có **> 10 MB DEX** (game > 50 MB) bắt buộc bật R8 shrinking/obfuscation tối thiểu **25%**, giữ RAM dưới ngưỡng bad-behavior (**200 MB** background/FGS, **400 MB** cached). | Bật `isMinifyEnabled = true`, `isShrinkResources = true`, upload `mapping.txt`. |
| **04/2027** | Toàn cầu | Mọi app có đăng nhập (bắt buộc hoặc tùy chọn, trừ game) phải hỗ trợ **Restore Credentials API** khi user đổi máy Android. | Tích hợp Credential Manager Restore API. |
| **04/2027** | Toàn cầu | **Foldables Adaptive Tier 3** (full màn hình, giữ state khi xoay/gập/resize, hỗ trợ multi-window) + nộp thêm **3 ảnh chụp foldable** (1:1 inner, 4:3 inner, 10:16 outer). Game áp dụng Tier 3 từ **08/2027**. | Test trên Foldable Emulator & chuẩn bị 3 ảnh listing. |
| **08/2027** | Toàn cầu | **`targetSdkVersion >= 37` (Android 17)** (bỏ opt-out khóa xoay/resize trên màn hình lớn; `READ_CONTACTS` hạn chế khi Contact Picker đủ dùng; cấm FGS cho geofencing). | Theo dõi lộ trình nâng API 37. |

### 1.3 Pháp lý khu vực (EU / US / Global — nếu bật phát hành quốc tế)

- **EU:** DSA Trader Status bắt buộc trên cả Apple & Play (thiếu sẽ bị gỡ khỏi EU); **EU AI Act Điều 50** (từ 02/08/2026): thông báo tương tác với AI trước lần dùng đầu + gắn nhãn machine-readable & hiển thị cho nội dung do AI tạo; **EU EAA** (từ 28/06/2025): chuẩn WCAG 2.1 AA / EN 301 549; **Directive (EU) 2023/2673** (từ 19/06/2026): nút "rút khỏi hợp đồng" trong 14 ngày nếu bán gói web/Stripe cho người dùng EU.
- **US / UK / Global:** COPPA (từ 22/04/2026) cho app có trẻ em <13 tuổi; US State Accountability Acts (TX, UT, LA, AL) dùng **Declared Age Range API** (iOS) / **Play Age Signals API** (Android — tuyệt đối không dùng tín hiệu tuổi cho quảng cáo/profiling); Brazil/Australia/Singapore chặn tải app 18+ nếu chưa xác minh tuổi; UK DMCCA (dự kiến 2027) cho subscription reminders & cooling-off; web subscription không bao giờ bắt "gọi điện / gửi email để hủy" (ROSCA / luật bang Mỹ).

---

## 2. Bản đồ bẫy từ chối phổ biến nhất (Từ X 2026 & 10 Repos)

### 2.1 Apple App Store — Top Traps & Fix

| Guideline / Mã lỗi | Bẫy hay dính ngoài thực tế | Cách xử lý triệt để |
|---|---|---|
| **2.1 App Completeness / Information Needed** | • Backend staging / localhost hoặc demo account bật 2FA.<br>• Dữ liệu mẫu toàn ngày trong quá khứ (reviewer mở ra thấy màn hình trống).<br>• Feature flag tắt để lại tab/mục trống ("Courses", "Coming soon").<br>• Link Terms / Privacy là text thường không bấm được, hoặc thiếu ở màn Login.<br>• Target phụ (iPad, Apple Watch) gửi sai field login nên lỗi 422.<br>• Apple yêu cầu video quay máy thật full flow + danh sách toàn bộ 3rd-party SDK (`@_meer_habib`). | • Test demo account trên **máy thật sạch** (tắt 2FA, seed data mới).<br>• Xóa hẳn module chưa hoàn thiện khỏi build.<br>• Link Terms & Privacy bấm được ở **cả Login & Signup**, mở bằng `SFSafariViewController` / `expo-web-browser`.<br>• Quay video 60–90s full flow trên máy thật, gắn link vào Review Notes. |
| **2.3 Accurate Metadata** | • Screenshot không khớp build hiện tại, chụp màn splash/login, hoặc dùng kích thước `1320×2868` (`APP_IPHONE_69` không tồn tại trên API — dùng `APP_IPHONE_67` `1290×2796`).<br>• Nhắc chữ `"Google Play"`, `"Android"` trong UI/text iOS.<br>• Giá hiển thị trong screenshot/preview lệch giá StoreKit thực tế.<br>• App Preview chèn khung điện thoại (device frame) hoặc cảnh tay người cầm máy. | • Chụp screenshot thật từ chính build nộp (đủ iPhone Dynamic Island + iPad 13" nếu hỗ trợ iPad).<br>• App Preview chỉ dùng raw screen capture thuần.<br>• Quét cross-platform string bằng `super-dev-store-check`. |
| **2.5.19 Hidden / Dormant Features** | Remote config bật tính năng sau khi Apple duyệt, hoặc mã bị obfuscate giấu chức năng. | Không giấu chức năng phía sau remote flag; minh bạch mọi tính năng trong Review Notes. |
| **3.1.1 & 3.1.2 IAP / Subscriptions** | • Có IAP nhưng thiếu nút **Restore Purchases** (`AppStore.sync()` / `restorePurchases()`).<br>• App miễn phí / B2B lỡ để chữ `"Solo plan"`, `"1 credit"`, `"Upgrade"` trong UI -> bị tính là purchase signal.<br>• App B2B có màn hình **public Sign Up** -> tự phá vỡ ngoại lệ 3.1.3(c) (chỉ được có Sign In).<br>• Link thanh toán Stripe/PayPal/Paddle cho hàng hóa số không gate theo `Storefront.current?.countryCode == "USA"`.<br>• Hiển thị giá quy đổi `"$3.33/tháng"` to hơn giá trừ tiền thực tế `"$39.99/năm"`.<br>• Hiện text "Free Trial" cho Apple ID đã hết điều kiện dùng thử. | • Gắn nút Restore Purchases rõ ràng; hiển thị giá trừ thực tế **to/đậm bằng hoặc hơn** giá quy đổi/tháng + ghi rõ chu kỳ gia hạn + link Terms & Privacy ngay trên paywall.<br>• Kiểm tra `Product.SubscriptionInfo.isEligibleForIntroOffer` trước khi hiện copy trial.<br>• B2B reader/enterprise: xóa màn public Sign Up và toàn bộ chữ price/credit/plan.<br>• Lần đầu nộp IAP/Subscription phải đính kèm cùng 1 App Version mới. |
| **3.2(f) Account Termination Risk** | *(Cảnh báo từ `@pbsIdentity` — cựu Giám đốc App Review 7 năm)*: Khi bị từ chối với lý do mơ hồ, dev đoán mò sửa qua loa rồi nộp lại liên tục -> dù lọt duyệt vẫn có thể bị quét lại & **khóa sạch tài khoản** dưới 3.2(f). | Không bao giờ đoán mò nộp lại. Xác định tận gốc nguyên nhân, đối chiếu toàn bộ checklist, trả lời rành mạch trong Resolution Center kèm bằng chứng. |
| **4.0 / 4.2 / 4.3 Design, Minimum Functionality & Spam** | • **Bẫy Review Notes 4.2 (`dursun`):** Tự viết `"small"`, `"niche"`, `"few dozen"`, `"invite-only"`, `"closed community"` -> Apple trích nguyên văn câu đó để reject!<br>• Bọc `WKWebView` / Capacitor mỏng không có tính năng native.<br>• Chỉ mở Google Maps mà không hỗ trợ Apple Maps (4.0).<br>• Icon / tên / screenshot trông như AI slop đại trà, hoặc làm lại ứng dụng clone ở ngách bão hòa (4.3 Spam) — hoặc dùng lại asset giống hệt nhau giữa nhiều app trên cùng 1 tài khoản (4.3(a)). | • Review Notes luôn mô tả app mở cho mọi người (nếu có khu riêng thì nêu rõ luồng public không cần tài khoản).<br>• Thêm giá trị native thực (navigation native, offline cache, widgets, notifications, Apple Maps).<br>• Thiết kế icon/screenshot sắc nét (`super-visual` + `super-ui`), chạy kiểm tra trùng lặp asset nếu có nhiều app. |
| **4.8 Sign in with Apple** | Tích hợp Google Sign-In / Facebook / GitHub mà không có **Sign in with Apple** ngang hàng. | Thêm Sign in with Apple cùng cấp bậc hiển thị (được miễn chỉ khi chỉ dùng email/password hoặc SSO doanh nghiệp). |
| **5.1.1 Privacy & Account Deletion** | • Thiếu `NS*UsageDescription` hoặc viết chung chung `"Cần camera"` (bẫy bare Expo/RN: sửa `app.json` nhưng không đồng bộ vào `ios/*/Info.plist`).<br>• Gọi xin quyền full Photo Library dù `PHPickerViewController` không cần quyền.<br>• Màn giải thích trước khi xin quyền (pre-prompt) ghi nút `"Allow"` / `"Allow Permissions"` hoặc có 2 nút Skip (Apple 5.1.1(iv) yêu cầu 1 nút `"Continue"` / `"Next"`).<br>• Xóa tài khoản bắt gửi email/gọi support, chuyển ra web, hoặc chỉ "deactivate" vẫn đăng nhập lại được. | • Viết purpose string cụ thể tên tính năng thực.<br>• Dùng `PHPicker` thay vì xin quyền toàn bộ ảnh.<br>• Nút pre-prompt đặt tên `"Continue"`, chỉ 1 lối thoát.<br>• Xóa tài khoản **ngay trong app**, xác thực lại mật khẩu, xóa vĩnh viễn + thu hồi token/OAuth grants, test đăng nhập lại phải thất bại. |
| **5.6 Manipulative Paywall** | Hiện ngay offer giảm giá sau khi user bấm đóng paywall chính (`$39.99 -> $29.99`), hoặc đồng hồ đếm ngược FOMO giả (`@seraleev`, `@Siron93`). | Bỏ hoàn toàn exit-intent downsell ngay lập tức và fake countdown timer. |
| **1.2 User-Generated Content (UGC)** | Thiếu 1 trong 4 trụ cột bắt buộc, hoặc chỉ giấu nút Report sau cử chỉ nhấn giữ (long-press) khiến reviewer không thấy. | Bắt buộc đủ 4: (1) nút `⋯` **nhìn thấy rõ** để Report trên mọi post/comment/message; (2) **Block 2 chiều**; (3) **Lọc nội dung phía server** trên mọi endpoint ghi; (4) **DM consent** (chỉ 1 tin nhắn đầu cho tới khi bên kia chấp nhận) + SLA xử lý vi phạm <24h. |
| **ITMS-91053 & Export Compliance** | Thiếu `PrivacyInfo.xcprivacy` (hoặc chưa add vào Copy Bundle Resources) khi dùng `UserDefaults`, `fileTimestamp`, `systemBootTime`, `diskSpace`, hoặc thiếu `ITSAppUsesNonExemptEncryption` trong `Info.plist`. | Khai báo đủ `NSPrivacyAccessedAPITypes` kèm mã lý do hợp lệ (`CA92.1`, `C617.1`, `35F9.1`, `E174.1`) và đặt `ITSAppUsesNonExemptEncryption = false` (nếu chỉ dùng TLS/HTTPS chuẩn OS). |

### 2.2 Google Play Store — Top Traps & Paperwork Blockers

| Hạng mục / Lỗi Play | Bẫy hay dính ngoài thực tế | Cách xử lý triệt để |
|---|---|---|
| **Day-1 Console Setup & 12 Testers × 14 Days** | Cắt hàng loạt bản AAB khi chưa tạo app trong Play Console, hoặc quên luật 12 testers / 14 ngày liên tục cho TK cá nhân sau 13/11/2023. | **Ngày 1**: Tạo app thủ công trong Play Console -> upload AAB đầu tiên lên **Internal Testing** để Google sinh Play App Signing Key -> chuyển Closed Testing sớm nếu là TK cá nhân mới. |
| **Data Safety Form Mismatch (#1 Play Reject)** | Khai báo không khớp dữ liệu SDK thứ 3 thu thập, hoặc click tay 50 màn hình bị mất dữ liệu ("0/9 saved"), hoặc thiếu link **Web Account Deletion URL** trả về HTTP 200. | Xuất CSV template từ Data Safety -> điền chuẩn khóa (`PSL_*`) -> Import + bấm xác nhận Import -> Export lại để diff kiểm chứng. Triển khai trang xóa tài khoản công khai trả về **HTTP 200** trước khi nộp. |
| **Bẫy `AD_ID` (Khóa release hàng giờ/ngày)** | Khai báo Advertising ID trong Play Console lệch với quyền `com.google.android.gms.permission.AD_ID` trong merged manifest của AAB (Firebase Analytics tự kéo quyền này vào). | Giải nén AAB kiểm tra thực tế trước mỗi lần nộp:<br>`unzip -p app.aab base/manifest/AndroidManifest.xml \| strings \| grep AD_ID`<br>Có quyền -> khai báo Yes + đúng mục đích; không quảng cáo/analytics -> chặn quyền trong manifest và khai báo No. **Tuyệt đối không bấm Yes gian dối để vượt cảnh báo.** |
| **Bẫy 2 khóa SHA-1 (Google Sign-In / Maps / App Links)** | Chỉ đăng ký Upload Key SHA-1 mà quên **Play App Signing Key SHA-1** (chỉ sinh ra sau lần upload AAB đầu tiên) -> Google Sign-In lỗi 400 hoặc Maps crash trên bản tải từ Play trong khi bản local chạy ngon. | Đăng ký **CẢ HAI SHA-1 & SHA-256** (Upload Key + Play App Signing Key từ Play Console → App Integrity) vào Android OAuth Client, Google Maps restriction và `assetlinks.json`. |
| **Demo Account & Social Login** | TK demo bật 2FA (reviewer gặp màn hình nhập OTP dù hướng dẫn ghi "No 2FA"), hoặc nút Google Sign-In lỗi 400 khi reviewer bấm thử. | Tắt hẳn 2FA trong DB cho TK demo; test đăng nhập thật trên bản ký Play trên máy thật; nhớ bấm **Add** trước khi **Save** trên form App Access (<=500 ký tự tiếng Anh). |
| **AndroidManifest & Gradle Release Blockers** | `android:debuggable="true"`, `usesCleartextTraffic="true"`, thiếu `android:exported` cho component có `<intent-filter>`, `targetSdk < 36`, Billing < 8, thiếu `Maps API key` trong `app.json` (`react-native-maps` crash ngay lúc khởi động Android!). | Chạy `super-dev-store-check <repo> --platform android` trước khi build AAB; kiểm tra chứng chỉ ký thật bằng `keytool -printcert -jarfile app.aab` (cảnh giác bản ký debug vẫn pass `jarsigner -verify`!). |
| **Sensitive Permissions & Foreground Service** | Xin `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE_LOCATION`, `READ_SMS`, `READ_CALL_LOG`, `QUERY_ALL_PACKAGES`, `MANAGE_EXTERNAL_STORAGE`, `READ_MEDIA_IMAGES/VIDEO` mà không có tính năng cốt lõi & video demo. | Xóa quyền thừa (dùng **Photo Picker** thay `READ_MEDIA_*`, **SMS Retriever API** thay `READ_SMS`, `<queries>` thay `QUERY_ALL_PACKAGES`). Nếu buộc phải dùng FGS -> khai báo đúng `android:foregroundServiceType` + quay video demo nộp Play Console. |
| **Release Upload & Countries Traps** | • Quên chọn **Countries/Regions** ở tab Production (mặc định trống -> 0 lượt tải dù đã Approved!).<br>• Privacy Policy URL trả về 404.<br>• Release notes thiếu tag ngôn ngữ `<en-US>...</en-US>` hoặc vượt 500 ký tự.<br>• `native-debug-symbols.zip` dính thư mục `__MACOSX` hoặc `.DS_Store`.<br>• Browser upload bị giới hạn ~10 MB với AAB 60 MB+. | • Kiểm tra Countries ở cả cấp App và Production track.<br>• Curl kiểm tra Privacy Policy URL & Account Deletion URL trả về `HTTP 200`.<br>• Đóng gói `native-debug-symbols.zip` với `-x "*/.DS_Store" -x "__MACOSX/*"`.<br>• Cấu hình Play Service Account (`eas submit -p android` hoặc `fastlane supply`) thay vì upload tay qua trình duyệt. |
| **Play duyệt nhanh không rút lại được** | Bản update có thể live sau 1 giờ và **không rollback được** — chỉ có thể tăng `versionCode` nộp bản mới. | **Luôn đưa lên Internal Testing trước**, test trên máy thật bản tải từ Play, rồi mới promote lên Closed/Production. Theo dõi **Play Vitals** ngay sau release. |

---

## 3. Quy trình 5 bước Test & Audit Chuẩn Trước Khi Lên Store

Mỗi khi Trí hoàn thành app (iOS / macOS / Android / RN / Expo / Flutter), chạy đúng 5 bước sau theo thứ tự:

### Bước 1 — Cổng Quét Tĩnh & Bảo Mật (Automated Local Gate)
```bash
# 1. Khởi tạo bộ checklist thủ công (.app-review-readiness.json + REVIEW-NOTES.md) nếu chưa có
super-dev-store-check /path/to/app --init-readiness

# 2. Chạy cổng kiểm tra chuẩn App Store + Google Play
super-dev-store-check /path/to/app --fail-on blocker

# 3. Chạy cổng bảo mật & secret scan bắt buộc (CRITICAL=0, HIGH=0)
super-sec-audit /path/to/app --fail-on-high

# 4. (Tùy chọn sâu) Chạy guard upstream của mjmirza (77+ rules code & manifest)
bash ~/.agents/skills/super-dev/engines/app-store-compliance/hooks/app-store-compliance-guard.sh /path/to/app

# 5. (Nếu đã cài binary Go `greenlight`) Quét luôn IPA / APK / AAB & App Store Connect metadata
# greenlight preflight /path/to/app
```

### Bước 2 — Kiểm tra Build Release & Binary Thực Tế
- **iOS / macOS:**
  - Archive bản `Release` (không test mỗi Simulator / Metro dev client — lỗi `.env` gitignored hoặc dynamic `import()` chỉ nổ ở standalone build!).
  - Cắm máy thật xem console log (`xcrun devicectl device process launch --console ...`).
  - Upload tin cậy qua `xcrun altool --upload-app -f build.ipa -t ios --apiKey <KEY_ID> --apiIssuer <ISSUER_ID>` (khóa `.p8` đặt tại `~/.appstoreconnect/private_keys/AuthKey_<KEY_ID>.p8`), chờ trạng thái chuyển sang `VALID` (upload thành công ≠ processing thành công).
  - macOS ngoài MAS: kiểm tra `codesign --verify --deep --strict` + `spctl -a -vv` + chứng chỉ **G2**.
- **Android:**
  - Build release `.aab` (`./gradlew bundleRelease`), xác nhận ký đúng Upload Key (không phải debug key!):
    ```bash
    keytool -printcert -jarfile app/build/outputs/bundle/release/app-release.aab
    ```
  - Kiểm tra `AD_ID` thật trong AAB để khớp 100% với khai báo Play Console:
    ```bash
    unzip -p app-release.aab base/manifest/AndroidManifest.xml | strings | grep -i AD_ID || echo "NO_AD_ID"
    ```
  - Đẩy lên **Internal Testing** trước, tải từ Play Store về máy Android thật test đăng nhập Google Sign-In, Maps, thanh toán, và xóa tài khoản.

### Bước 3 — Test 7 Kịch Bản Sống Còn Trên Thiết Bị Thật
1. **Clean Install + Mạng Chậm + Signed Out:** Mở lần đầu không crash, không màn hình trắng, có luồng xem trước/public rõ ràng.
2. **Permission Denial Recovery:** Từ chối mọi quyền (Camera, Mic, Location, Photos, Notifications) — app vẫn chạy mượt, báo hướng dẫn lịch sự, không crash, không kẹt vòng lặp.
3. **Keyboard & Safe Area + Đa Cỡ Màn Hình:** Kiểm tra nút Submit không bị bàn phím che, kiểm tra iPad / Foldable / xoay ngang-dọc giữ state.
4. **Demo Account Flow (Clean Device, No 2FA):** Đăng nhập bằng chính tài khoản ghi trong Review Notes + thử bấm Google/Apple Sign-In.
5. **IAP Sandbox + Restore Purchases:** Mua gói trong Sandbox -> thoát mở lại -> bấm Restore Purchases -> mở đúng quyền; kiểm tra copy giá, chu kỳ, link Terms & Privacy.
6. **Account Deletion Full Cycle:** Xóa tài khoản ngay trong app -> đăng nhập lại phải báo không tồn tại; kiểm tra Web Account Deletion URL & Privacy Policy URL đều trả về `HTTP 200`.
7. **Quay Video Walkthrough (60–90s):** Quay liền mạch trên máy thật từ lúc mở app tới các tính năng chính, IAP và xóa tài khoản -> đính kèm vào Review Notes.

### Bước 4 — Chốt Listing, Pháp Lý & Review Notes
- Dùng mẫu tại `companions/store-compliance/review-notes.template.md` (Apple <=4,000 ký tự, cấm từ khóa 4.2; Google Play <=500 ký tự tiếng Anh).
- Kiểm tra toàn bộ mục khai báo Store: Age Rating (kèm **Việt Nam Nghị định 147**), Privacy Labels / Data Safety CSV, Multiseat subscription (Apple), Countries/Regions Production track (Play), DSA Trader (EU), AI Consent & Notice (nếu dùng AI).
- Cập nhật kết quả thực tế vào `.app-review-readiness.json` (`checked_on` = hôm nay, không để `fail` hoặc `todo` khi bật `"enforce": true`).

### Bước 5 — Chạy Lại Gate Cuối Cùng Trước Khi Bấm Submit
```bash
super-dev-store-check /path/to/app --fail-on blocker
```
Chỉ nộp khi **cả 2 nửa** đều `CLEAR` (0 BLOCKER, 0 `fail` trong readiness file, 0 CRITICAL/HIGH từ `super-sec-audit`).

---

## 4. Quy trình Xử Lý Khi Bị Từ Chối (Rejection Recovery & Appeal)

1. **Dừng ngay — KHÔNG bấm nộp lại mù quáng** (tránh bẫy khóa tài khoản **3.2(f)** và tránh nộp nhầm build cũ!).
2. **Bẫy đổi build trên App Store Connect:** Hủy `reviewSubmission` hiện tại trước -> đợi chuyển hoàn toàn sang `DEVELOPER_REJECTED` -> gắn build mới -> gọi `GET` xác nhận build mới đã gắn đúng trước khi bấm nộp lại. Nếu version đã được approve trước đó (lỗi ITMS-90062/90186), phải tăng `version` và build lại IPA.
3. **Chẩn đoán đúng loại từ chối:**
   - **Lỗi kỹ thuật/code (2.1, 3.1.1, 4.8, 5.1.1, ITMS-*):** Sửa tận gốc -> test lại trên máy thật -> chạy lại **toàn bộ checklist** (sửa lỗi này rất dễ kích hoạt lỗi khác ở vòng review tiếp theo).
   - **Lỗi hiểu nhầm / 4.2 / 4.3 Spam:** Tham khảo `engines/app-store-review-check/SKILL.md` (chế độ *Rejection Recovery* & *4.3 Spam Analysis*) — trả lời từng điểm trong Resolution Center bằng giọng chuyên nghiệp, nêu rõ giá trị khác biệt & đối tượng sử dụng, kèm video quay máy thật chứng minh.
   - **Cấm tranh cãi cảm tính:** Mỗi câu trả lời phải gắn bằng chứng cụ thể (số build, màn hình, đường dẫn bấm, URL video).

---

## 5. Engines & Nguồn Tổng Hợp Đã Tích Hợp Trong `super-dev`

### 5.1 Vendored Engines (tự động đồng bộ qua `super update --sync`)
- `engines/app-store-compliance/` — `mjmirza/app-store-compliance` (`11,965★`, 128 rejection patterns, 118 tracked deadlines 2026–2027, `app-store-compliance-guard.sh`, Apple + Google Play + EU/Global).
- `engines/app-store-preflight/` — `truongduy2611/app-store-preflight-skills` (`1,446★`, phân loại theo loại app: AI, Subscription/IAP, UGC, Crypto/Finance, Health, Kids, macOS, VPN, Games).
- `engines/mobile-app-shipping/` — `dursunyartasi/app-store-review-playbook` (15 rejection thực chiến trên 8 app 2026, TestFlight, Google Play Console, Android build/signing traps).
- `engines/app-store-review-check/` — `furkancingoz/app-store-review-skill` (3 chế độ: Pre-Submission Audit, Rejection Recovery, 4.3 Spam Analysis).
- `engines/storevet/` — `egg3552/StoreVet` (bảng tra cứu nhanh Apple Guidelines & Google Play Policies cho Swift, Kotlin, RN, Flutter).

### 5.2 Tracked Companion Tools (theo dõi SHA trong `UPSTREAM-WATCH.md`)
- `RevylAI/greenlight` (`2,514★`, Go CLI quét code + Privacy Manifest + AndroidManifest + binary IPA/APK/AAB + ASC metadata).
- `namedtoaster/The-Last-Mile` (workflow ship end-to-end App Store & Google Play).
- `Nikolai-Iakubovskii/app-paywall-pilot` (chuẩn hóa paywall & Subscription Compliance Watchlist 2026–2027).
- `mikusnuz/app-publish-mcp` (MCP server 91 tools điều khiển App Store Connect & Google Play Console).

### 5.3 Nguồn X Thực Chiến Đã Crawl & Đối Chiếu (`[VERIFIED]` 2026-12-16)
- `@pbsIdentity` (Phillip Shoemaker, cựu Head of App Review 7 năm, 2026-10-30): Rủi ro khóa tài khoản **3.2(f)** khi sửa đoán mò nhiều lần trên thông báo reject mơ hồ.
- `@nickgdwn` (2026-10-17): Diff 10 thay đổi Apple Guidelines 10/2026 — **2.5.19** cấm tính năng ẩn/dormant, **2.3.14** creative assets, **3.2.2** CFD/FOREX, bắt buộc UGC safeguards & hồ sơ pháp lý trước khi nộp.
- `@seraleev` (2026-04-09): Apple siết **Guideline 5.6** chặn paywall giảm giá ngay sau khi user đóng paywall chính.
- `@_meer_habib` (2026-05-01): **Guideline 2.1 Information Needed** yêu cầu video máy thật full flow, walkthrough, demo login, liệt kê toàn bộ 3rd-party services (AI, payment, auth).
- `@Siron93` (2026-10-17/20): 51 app bị gỡ trong 30 ngày (15 app AI photo/video, gồm app doanh thu ~$550K/tháng dùng fake checklist + paywall đếm ngược 10 phút).
- `@betomoedano` (2026-11-19): Bộ 12 mobile skills cho iOS & Xcode 27 (gồm Apple App Resizability & ASO).
- `@casparbuilds` & `@adamlyttleapps` (2026-11-20/21): Tránh giao diện/icon/screenshot kiểu AI slop & clone bão hòa (4.2 / 4.3).
- `@DreamflowApp` (2026-02-03): 3 điểm mù của web preview — luồng từ chối quyền trên máy thật, bàn phím/safe-area che nút Submit, crash chỉ xảy ra ở bản standalone release.
- `@RoundtableSpace` & `@josesilesdata` (2026-11-28 / 2026-12-15): Tỷ lệ reject ~1/4 (1.93M / 7.77M lượt nộp) và quy trình quét preflight tự động trước khi nộp.
