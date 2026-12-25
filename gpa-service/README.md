# 台科選課助手 GPA 服務

商店版 1.1.0 在 store-extension 目錄。載入該目錄或直接把目錄內的檔案壓成 ZIP，manifest.json 須位於根目錄。

Worker 提供 GET /v1/gpa。複製 wrangler.example.json 到本機設定檔，指定 D1 的 ID，綁定名稱為 DB。使用 schema.sql 初始化資料表。

每筆摘要含課號、按人數加權的平均 GPA、同名參考旗標及學期 GPA 的 JSON 物件。ref 為 0 表示同課號，1 表示按 115-2 課表同名推定。更新前依課號與學期去重，合併時依人數加權。正式資料含 106-2 至 114-2 的部分學期，未涵蓋所有課程。服務端快取一小時，插件本機快取一天，管理頁可以手動同步。

資料來源為 [myNTUST (myntust.com)](https://myntust.com/)。請遵守[授權條款](https://myntust.com/opendata/rule)，不要提交原始成績、私人版匯出或帳戶憑證。
