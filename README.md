# WatchHours

WatchHours 把 iPhone「健康」导出的 ZIP 变成一份设备报告。点一块 Apple Watch，就能看到它陪你运动了多久、记录了多少次训练，以及这段时间里的心率和睡眠。设备、日期和统计结果都可以一起保存成分享图。

[在线使用 WatchHours](https://watchhours.vernalbarge4.chatgpt.site/)

<img src="docs/sample-report.png" alt="示例报告，包含三款 Apple Watch 的官方产品图和一年内的运动统计" width="340">

## 在本机打开

在仓库根目录运行以下命令，需要安装 Python 3。

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

打开 [本机的 WatchHours](http://127.0.0.1:8000/)。首页会先展示一份虚构的示例报告，方便试用型号切换、日期筛选和图片导出。部署到静态托管服务时，将发布目录设为 `dist` 即可。

## 读入自己的记录

1. 在 iPhone 打开「健康」，轻点右上角头像。
2. 选择「导出所有健康数据」，将 ZIP 存储到「文件」。
3. 在 WatchHours 点「导入数据」，选择 ZIP 或解压后的健康 XML。

解压和分析都在浏览器本地完成。刷新页面会清除本次导入的个人报告。

## 数据怎么看

- **手表**按型号汇总训练时长和次数，可以查看运动项目占比、每周和每月趋势。
- **心率与睡眠**采用有记录的样本。估算心跳只覆盖同一来源相隔不超过 60 秒的连续读数。重叠的睡眠阶段只计算一次。
- **iPhone**统计步数与步行跑步距离记录覆盖的时长、日期、步数和距离。亮屏时长可在 iPhone 的「屏幕时间」中查看。
- **产品图与分享**覆盖 20 款 Apple Watch 和 52 款 iPhone。颜色和表带采用 Apple 官方示例搭配。分享图提供 1080 × 1350 和 1080 × 1080 两种尺寸。

## 源码与测试

| 文件 | 用途 |
| --- | --- |
| `dist/src/reader.js`、`health.js`、`worker.js` | 读取 ZIP / XML、识别型号并合并记录 |
| `dist/src/report.js`、`gallery.js`、`app.js` | 汇总指标、选择表款和绘制界面 |
| `dist/src/poster.js` | 在浏览器中绘制可下载的 PNG |
| `tests/` | 使用虚构记录核对统计结果、产品图及型号匹配 |

使用 Node.js 22 或更高版本，在仓库根目录运行测试。

```sh
node --test tests/health.test.mjs tests/gallery.test.mjs
```

## 开源许可与素材

WatchHours 的原创代码采用 MIT 许可，允许使用、修改、分发和商用。分发代码副本时请保留版权与许可声明。[MIT 许可全文](LICENSE)

Apple 产品图（包括示例报告中的产品图）及相关商标权利归各自权利人所有，使用这些素材须遵循权利人的条款。每款设备都附有 Apple 官方说明页和原始产品图链接。[产品图来源清单](dist/assets/devices/catalog.json)

硬件型号名称来自 DeviceKit，ZIP 解码使用 fflate。Geist 和 Instrument Serif 字体随项目提供。对应的许可分别保存在资源目录中。[型号表许可](dist/assets/model-names-license.txt) · [fflate 许可](dist/vendor/fflate-LICENSE.txt) · [Geist 许可](dist/assets/geist-LICENSE.txt) · [Instrument Serif 许可](dist/assets/instrument-serif-LICENSE.txt)
