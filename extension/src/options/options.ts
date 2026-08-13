import { readStorage } from '../lib/storage'

const style = document.createElement('style')
style.textContent = 'body{font:16px/1.6 system-ui;margin:0;background:#f5f7f6;color:#173342}main{max-width:720px;margin:60px auto;background:#fff;padding:32px;border-radius:16px;border:1px solid #dce4e5}code{background:#edf2f2;padding:2px 5px;border-radius:4px}'
document.head.append(style)
void readStorage().then(storage => {
  document.querySelector('#summary')!.textContent = `目前保存 ${storage.stats.course_count} 門課、${storage.stats.record_count} 筆 GPA。`
})
