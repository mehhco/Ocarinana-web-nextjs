# 环境变量配置检查清单

## ✅ 测试结果

直接测试百度API成功！返回：`{"remain":9,"success":1}`

## ⚠️ 重要发现

**Token字符差异问题：**

从 Vercel 环境变量截图和百度站长平台对照，token 最后一位存在歧义：

- 一处看起来是**数字 `1`**
- 一处看起来是**小写字母 `l`**

具体值不再记录在本文件中，请直接对照百度站长平台「普通收录 → API 提交」页面显示的 token 逐字核对。

> **2026-11-27 备注**：该 token 曾被明文记录在此文件中，并已进入 git 历史（commit b4eba2d）。
> 如果这个仓库可能被他人访问，请在百度站长平台重置 token，再更新 Vercel 环境变量并重新部署。
> 重置后旧的推送地址立即失效，所以这是一次性动作，做完就不需要再管。

## 🔍 需要检查的事项

### 1. Token字符确认
请仔细对比Vercel环境变量中的token与百度站长平台显示的token：
- 最后一位是 `1`（数字）还是 `l`（小写字母L）？
- 所有字符是否完全一致（包括大小写）？

### 2. 环境变量配置
在Vercel中确认：
- `BAIDU_PUSH_SITE` = `https://www.ocarinana.com` ✅
- `BAIDU_PUSH_TOKEN` = 与百度站长平台显示的**完全一致**

### 3. 测试方法
如果token正确，可以通过以下方式测试：

**方法1：直接测试百度API（已验证成功）**
```powershell
curl.exe -X POST "http://data.zz.baidu.com/urls?site=https://www.ocarinana.com&token=YOUR_TOKEN" -H "Content-Type: text/plain" -d "https://www.ocarinana.com"
```

**方法2：通过我们的API路由测试**
```powershell
Invoke-RestMethod -Uri "https://www.ocarinana.com/api/seo/baidu-push" -Method POST -ContentType "application/json" -Body '{"url": "https://www.ocarinana.com"}'
```

## 📝 下一步

1. 确认token字符完全正确
2. 如果token有误，在Vercel中更新环境变量
3. 重新部署应用
4. 测试API路由是否正常工作

