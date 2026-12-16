# Deckly · 叠页

A local-first visual editor for HTML presentations. Open **index.html** in Chrome or Edge. No build, server, account or AI key required.

下载并解压仓库，双击 **index.html**。试着双击示例中的「潮汐之间」改标题，拖动文字，再点击「导出 HTML」。下载的文件可单独放映，也能重新导入 Deckly。

## 使用

- 点击缩略图切换页面，＋ 新增一页。选中元素后拖动右下角调整尺寸，方向键微调，Shift 加速，Delete 删除。
- 使用工具栏添加文字、图片或矩形。源码窗口可修改整份文稿的样式与页面片段。
- Ctrl+Z 撤销，Ctrl+Y 重做，Ctrl+S 导出。历史记录只保存在本次会话，关闭或刷新前请导出。
- 放映时点击或按右箭头前进，左箭头返回。Esc 退出编辑器放映。

## 给 HTML 生成工具的格式建议

按 1280 × 720 像素设计。每页使用一个平级的 section，推荐加 data-page。样式放入 style 标签，图片用 data URL 或内联 SVG。各页默认可见，翻页由 Deckly 处理。

```html
<style>
  .slide { padding: 80px; background: ivory; color: navy }
  h1 { font-size: 88px }
</style>
<section class="slide" data-page><h1>第一页</h1></section>
<section class="slide" data-page><h1>第二页</h1></section>
```

## 原型限制

仅导入可信文件并保留原件。导入优先识别 data-page、.slide 或 data-slide，再尝试 section，其余按单页处理。页面容器统一转为 section，外围布局、复杂变换、嵌套文字和依赖原框架的样式可能变化。编辑时暂停 CSS 动画。脚本、事件、表单、外部样式和网络图片不受支持。导出包含独立翻页脚本。导入过滤不保证恶意 HTML 安全。

## 开发

编辑器无运行时依赖。可选测试需要 Node.js、Playwright 和本机 Chrome。运行 `npm install --no-save --package-lock=false playwright` 后执行 `node smoke.cjs`。

[MIT License](LICENSE)
