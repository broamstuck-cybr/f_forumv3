# QA Report — F-Forum v3 (Strict Vault-Only Mode & Colab Training Pack)

- **Project:** `f_forumv3`
- **Commit:** `8b0d041` (`feat(colab,ai): add Qwen2.5-Coder Colab Pro training pack, 884-row Vault JSONL dataset & Strict Vault-Only mode`)
- **Date:** 2026-12-08
- **Scope:**
  - `src/features/admin/AdminView.tsx` & `src/types/index.ts`: Strict Vault-Only checkbox (`gwStrictVaultOnly`) under **Cài đặt hệ thống & AI Gateway** (`adm-check-label`, `min-height: 44px`).
  - `server/adminStore.ts`, `server/aiEngine.ts`, `server/fforumKnowledge.ts`: `strictVaultOnly` persistence, `evaluateStrictVaultScope` pre-flight guard, `STRICT_VAULT_SYSTEM_MANDATE` suffix injection, and automatic Gemini fallback when a Colab HTTPS tunnel is offline.
  - `colab/` & `scripts/export-colab-dataset.mjs`: `fforum_qwen25_coder_7b_train_and_serve.ipynb` (`nbformat: 4`, 6 cells), `fforum_vault_train.jsonl` (796 rows), `fforum_vault_val.jsonl` (88 rows, 884 total), and `colab/README.md`.
  - Visual & runtime verification of `/`, `/workspace`, and `/admin` across local `dist/` and live `https://fforum3.vercel.app` (`1440px`, `768px`, `390px`).

## Grader 1 — Deterministic Gate & Build/Artifact Checks
1. **Typecheck (`npm run typecheck`):** `tsc --noEmit` completed with `exit 0`.
2. **Static CSS & Viewports (`visual_check.sh`):** Passed (`exit 0`); zero `transition: all` violations, fresh `.qa/1440.png`, `.qa/768.png`, `.qa/390.png`, and empty `.qa/console.txt` (0 runtime errors).
3. **Click-Through Audit (`ui_interaction_audit.mjs`):** `PASS` — 15 controls clicked, `blocking: []`, `warnings: []`.
4. **Web Gate (`web_gate.py --no-build`):** `9/11 PASS · 0 lỗi chặn · VERDICT: PASS` (only pre-existing comment-density warning in `scripts/sync-v2-resources.mjs`).
5. **Colab Pack Verification:** Confirmed `796` train + `88` val rows (`884` total) and valid `nbformat: 4` notebook JSON (`6` cells).
6. **Live vs Local Route Check (`/workspace` & `/admin` at `1440px` and `390px`):** Both local `dist/` and live `https://fforum3.vercel.app` rendered identically with `overflow=0` on all viewports and `ERRORS: []` (zero console or page errors).

## Grader 2 — Rubric Web v9.0 (5 Axes)

| # | Trục đánh giá | Điểm | Nhận xét ngắn |
| :-: | :--- | :-: | :--- |
| 1 | Ấn tượng Above-the-fold 3s | **19 / 20** | Trang chủ, `/workspace` (split-pane 1440px / tab switch 390px) và `/admin` (Cổng Quản trị) rõ trọng tâm ngay trong 3s. |
| 2 | Nhịp khoảng trắng & căn lề | **18 / 20** | Nhịp spacing 8px đồng đều, `0px` tràn ngang trên cả local `dist/` và live `fforum3.vercel.app` ở `1440 / 768 / 390px`. |
| 3 | Tương phản & dấu tiếng Việt | **19 / 20** | Nền tối `#07130f` tương phản sắc nét, font tiếng Việt hiển thị đầy đủ dấu, không lỗi fallback hay lệch dòng. |
| 4 | Tiểu tiết rìa, tương tác & Điều 13 | **18 / 20** | `15` lượt bấm sạch lỗi, `.adm-check-label` giữ vùng chạm `min-height: 44px`, bo góc đồng tâm và nút icon gọn đúng chuẩn. |
| 5 | Độ tinh xảo & chống AI slop | **19 / 20** | Nhất quán 1 Design System, không gradient tím-xanh hay emoji rác; mã nguồn + bộ dữ liệu Colab khớp thực tế kho F-Forum. |

- **Total Score:** **93 / 100**
- **VERDICT: PASS**

## Minor Polish Notes (Non-Blocking)
1. `[390px] /workspace`: Nút `"Hỏi kho mẫu"` nằm ngay mép dưới vùng cuộn nên bị phần banner `"Đăng nhập hoặc gắn API Key..."` che nhẹ một phần khi chưa cuộn xuống.
2. `[1440px / 390px] /admin`: Nút icon con mắt hiện/ẩn mật khẩu ở form đăng nhập đang đặt bên ngoài viền input thay vì lồng gọn bên phải trong ô nhập.
3. `src/features/admin/AdminView.tsx`: Nhãn checkbox `gwStrictVaultOnly` dùng `style={{ marginBottom: '12px' }}` inline và nhãn khá dài; nên chuyển khoảng cách vào class CSS theo token và cân nhắc `align-items: flex-start` khi chữ xuống 2–3 dòng trên màn hình hẹp.
