# drama-kit

drama 服务（`/api/drama/v1`，代码在 turing-media 仓库 `drama-service/`）的共享前端包：接口客户端、类型、重绘（风格转绘）的通用组件。两个宿主共用：

| 宿主                          | 引用方式                                                         | 认证                                             | 视频播放               |
| ----------------------------- | ---------------------------------------------------------------- | ------------------------------------------------ | ---------------------- |
| tumeiai 网页（本仓库 `web/`） | 别名 `@drama-kit`（`vite.config.ts`、`tsconfig.json`）           | 同域登录 Cookie                                  | 接口给的地址直接播放   |
| manju-studio 客户端           | `scripts/sync-drama-kit.mjs` 拷到 `src/shared/vendor/drama-kit/` | 主进程注入 `Authorization: Bearer <new-api Key>` | 主进程下载到本机后播放 |

约定：

- 不依赖 Ant Design、React Query、路由；只依赖 React。
- 样式只用 `--dk-*` 变量（见 `src/repaint/repaint.css`），宿主在外层把 `--dk-host-*` 映射到自己的主题。
- 文件选择、视频地址、下载由宿主通过 props 提供（`pickFile`、`resolveMedia`、`onDownload`）。
- 改了这里，manju-studio 要重新跑同步脚本。
