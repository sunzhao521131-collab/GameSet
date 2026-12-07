# Earshot：音效

Earshot 用文字描述生成音效，不需要音频素材，也不在运行时加载模型。所有成品都是本地渲染出来的，可以自由使用。

- 上游：<https://github.com/Leonxlnx/earshot>
- 本地源码：`tools/earshot/`
- 运行脚本：`tools/scripts/earshot-run.sh`
- 每个游戏的音频目录：`games/<id>/audio/`

## 1. 安装

```bash
git clone https://github.com/Leonxlnx/earshot tools/earshot
bash tools/scripts/setup-earshot.sh
tools/scripts/earshot-run.sh --version
```

需要 `uv` 在 PATH 上；要输出 mp3/ogg，还需要 `ffmpeg` 在 PATH 上。所有 Python、依赖和缓存都在 `tools/_toolchain/earshot/`。

## 2. 目录与 spec

```
games/<id>/audio/
├── sounds.json      spec：一次生成全部音效
├── manifest.json    Earshot 写的清单
└── *.mp3 / *.ogg    成品
```

`games/<id>/audio/sounds.json`：

```json
{
  "format": "ogg,mp3",
  "sounds": [
    { "name": "countdown", "want": "a short dry electronic countdown beep", "n": 1 },
    { "name": "boost", "want": "a fast rising turbo whoosh", "n": 1 },
    { "name": "hit", "want": "a heavy short metallic crash", "n": 1 },
    { "name": "pickup", "want": "a bright short pickup chime", "n": 1 },
    { "name": "shield", "sound": "shield/block", "n": 1 },
    { "name": "overtake", "sound": "whoosh/pass", "n": 1 },
    { "name": "finish", "want": "a short victory fanfare", "n": 1 },
    { "name": "engine", "sound": "engine/chip", "loop": true }
  ]
}
```

字段：

- `name`：游戏里引用的名字。
- `want`：英文描述，Earshot 只读英文。
- `sound`：直接指定目录里的设计 ID，比 `want` 更可控。
- `n`：生成几个 take；需要随机变化的音效可以多生成几个。
- `loop`：循环音。循环必须用 ogg/webm/wav/flac，**不要用 mp3**，mp3 接缝会有停顿。
- `format`：推荐 `"ogg,mp3"`；ogg 给支持的浏览器，mp3 给 Safari 兜底。

## 3. 生成

```bash
# 查可用设计
tools/scripts/earshot-run.sh sounds --search splash

# 一次生成全部音效（不要一条一条生成，否则音量不平衡）
tools/scripts/earshot-run.sh make --spec games/<id>/audio/sounds.json -o games/<id>/audio
```

检查每一条输出。看到：

```text
earshot makes no X; Y is only the nearest sound it has
```

说明这是「替身」，不是想要的声音。改 `want` 的措辞，或用 `sound` 指定更准确的设计，然后重新生成。

## 4. 在游戏里播放

照 `games/waterslide/Sfx.ts` 或 `games/neon-rush/Sfx.ts` 写一层薄封装：

```ts
const urls = {
  hit: new URL('./audio/hit.mp3', import.meta.url).href,
  engine: new URL('./audio/engine.ogg', import.meta.url).href,
};

export class Sfx {
  private ambient: HTMLAudioElement | null = null;

  play(name: 'hit'): void {
    const audio = new Audio(urls[name]);
    audio.volume = 0.8;
    void audio.play().catch(() => undefined);
  }

  startAmbient(): void {
    if (!this.ambient) {
      this.ambient = new Audio(urls.engine);
      this.ambient.loop = true;
      this.ambient.volume = 0.14;
    }
    void this.ambient.play().catch(() => undefined);
  }

  pauseAmbient(): void {
    this.ambient?.pause();
  }

  dispose(): void {
    this.ambient?.pause();
    this.ambient = null;
  }
}
```

约定：

- 一次性音效直接 `new Audio`；循环音单独保持一个实例。
- 浏览器不允许自动播放，音频要在用户点击/触摸「开始」之后才启动。
- `onPause()` 暂停循环音，`onResume()` 恢复；`onStart()` 重置循环音。
- 循环音需要跨浏览器兜底：`canPlayType('audio/ogg; codecs="vorbis"')` 不可用时用 mp3/flac/m4a 替代。
- 路径一律 `new URL('./audio/xxx.mp3', import.meta.url).href`，不要以 `/` 开头。
- 成品音频提交进仓库；运行时不依赖 Earshot。
- 音量在游戏里按事件调整；spec 已经做过整体平衡，不要逐条改响度。
- 手机扬声器小：关键提示音（命中、拾取、失败）要清晰；环境音不要盖过它们。

## 5. 常见问题

- 一条一条生成音效会导致音量不平衡；所有音效用一次 `--spec` 调用。
- 输出里出现 `earshot makes no X` 就是替身，换措辞或指定 `sound`。
- 循环音用 mp3 会在接缝处停顿；循环用 ogg/webm/wav/flac。
- Safari / WebKit 需要非 Ogg 兜底；循环音尤其要测。
- 浏览器禁止自动播放；音频要在用户手势后启动。
- 音频路径同样不能用 `/` 开头。
