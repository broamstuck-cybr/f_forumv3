# Huấn Luyện & Nối Model AI Riêng Trên Google Colab Pro Cho F-Forum

Thư mục này chứa bộ dữ liệu đóng khung kho tài nguyên F-Forum và Notebook Google Colab Pro sẵn sàng chạy:

- `fforum_qwen25_coder_7b_train_and_serve.ipynb`: Notebook huấn luyện `Qwen2.5-Coder-7B-Instruct` bằng Unsloth QLoRA (~20–30 phút trên GPU L4/A100) và mở cổng OpenAI-Compatible HTTPS qua Cloudflare Tunnel.
- `fforum_vault_train.jsonl` (`796` mẫu) và `fforum_vault_val.jsonl` (`88` mẫu): Xuất tự động từ `320` mẫu gốc MotionSites, `58` công thức Source of Knowledge, `320` khối HTML/CSS/JS trong kho Vault, `90` nhóm tra cứu và `96` mẫu từ chối câu hỏi ngoài phạm vi.

## Cập nhật lại bộ dữ liệu khi thêm mẫu mới

```bash
node scripts/export-colab-dataset.mjs
```

## Cách chạy nhanh trên Google Colab Pro

1. Mở `fforum_qwen25_coder_7b_train_and_serve.ipynb` trên Google Colab và chọn Runtime GPU (`L4` hoặc `A100`).
2. Chạy lần lượt từ Bước 1 đến Bước 4 để train và kiểm thử câu trả lời đúng kho / từ chối ngoài kho (adapter được tự động lưu vào Google Drive).
3. Chạy Bước 5 để nhận bộ 3 thông số `Base URL` (`https://....trycloudflare.com/v1`), `API Key` và `Model ID` (`fforum-qwen25-coder-7b`).
4. Dán vào trang Quản trị F-Forum -> Tab `Hệ thống` -> **Cổng riêng / Tunnel** và bật công tắc **Đóng khung Kho Tài Nguyên**. Khi tắt Colab, web sẽ tự động chuyển dự phòng sang bộ khóa Gemini sẵn có và vẫn giữ nguyên chế độ đóng khung kho tài nguyên.
