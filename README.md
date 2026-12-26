<img src="resources/icon.png" alt="Sunny app icon" width="96" height="96">

# Sunny

Sunny is a local-first PDF viewer and annotation editor for macOS, Linux and Windows. Open PDFs in tabs,
highlight text, add notes, images and visible signatures, and reorder or export pages.

## Download

Open the [latest GitHub release](https://github.com/Bruno-Nicolo/sunny/releases/latest)
and choose the file for your system. Linux and Windows downloads start with the next release.

- **macOS 13 or later** — Use `arm64.dmg` for Apple silicon or `x64.dmg` for Intel.
  Open the disk image and drag **Sunny** into **Applications**. If macOS blocks the
  ad hoc signed build, see [Apple’s instructions](https://support.apple.com/en-us/102445).
- **Linux x86-64** — Download the `.AppImage`, make it executable
  (`chmod +x Sunny-*-x86_64.AppImage`), then run it. If FUSE is unavailable, run the file
  with `--appimage-extract-and-run`. The launcher uses Chromium's sandbox when the system
  allows unprivileged user namespaces. [AppImage troubleshooting](https://docs.appimage.org/user-guide/troubleshooting/fuse.html)
- **Windows x64** — Run the `x64-setup.exe` installer. The installer is unsigned and
  Windows SmartScreen may show a prompt.

## Using Sunny

Open a PDF with **Ctrl+O** and save edits with **Ctrl+S** (**⌘O** and **⌘S** on macOS). See the
[user guide](docs/using-sunny.md) for page organization, recovery and keyboard shortcuts.

PDF viewing and editing run on your computer. If you send an optional AI chat request, the
provider you select receives the prompt and relevant excerpts, attachments and conversation
context. Region attachments can include unsaved annotations. You can turn off requests in
**AI settings → Allow AI requests**.
See [AI chat data handling](docs/ai-chat.md#data-flow-and-citations).

[Report a bug](https://github.com/Bruno-Nicolo/sunny/issues/new/choose) ·
[Build from source or contribute](CONTRIBUTING.md) · [MIT License](LICENSE)
