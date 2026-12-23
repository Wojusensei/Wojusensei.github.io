---
title: FreeCAD 贡献日志
description: 为了入选 GSoC 的铺垫之路。依旧地，我选择了 C/C++
date: 2026-12-23
tags: [随笔, 开发]
cover: /images/freecad.webp
---

## 起因

FreeCAD 是一款开源的多平台免费 CAD 软件。如果你有时间看一眼其仓库语言构成你就会发现，这依旧是个 C/C++ 与 Python 构成的仓库。这正中我的下怀。恰好，这个仓库连续几年参与了“谷歌开源之夏”，也即 GSoC；参与 GSoC 正好在我的生涯规划之内，我很荣幸为开源社区做一份来自我自己的微不足道的贡献。

## GFI

FreeCAD 的 issue #15966 是 2024 年 8 月开的：`newDocument("some-thing")` 能建文档，`closeDocument("some-thing")` 却抛 `NameError: Unknown document 'some-thing'`。issue 里试了 `something`、`some_thing` 都没问题，名字里一带 `-` 就挂。到了 2026 年还有人在 weekly build 上复现，加上这是个 GFI ，所以这次我顺手把它修了。

tldr：[PR #35225](https://github.com/FreeCAD/FreeCAD/pull/35225) · [issue #15966](https://github.com/FreeCAD/FreeCAD/issues/15966)，涉及的核心文件 `src/App/ApplicationPy.cpp`

`newDocument()` 在真正建文档之前会用 `Base::Tools::getIdentifier()` 把名字规范化：非法的标识符字符换成 `_`，首字符不合法就补一个 `_`。所以 `newDocument("some-thing")` 建出来的文档内部名字是 `some_thing`，Label 还是 `some-thing`。

而 `sCloseDocument()` 里只做了一次精确查找：

```cpp
Document* doc = GetApplication().getDocument(pstr);
```

`DocMap` 的键是规范化后的内部名字，拿 `some-thing` 去查当然查不到，于是报 `Unknown document`。创建时改名、关闭时不认原名，问题就在这。

## 我的改法

精确查找失败后，如果传入的名字非空，就再用 `getIdentifier()` 规范一遍，拿规范后的名字查第二次；查到之后直接把解析出来的 `Document*` 传给 `Application::closeDocument()`：

```cpp
Document* doc = GetApplication().getDocument(pstr);
if (!doc && pstr[0] != '\0') {
    const std::string identifier = Base::Tools::getIdentifier(pstr);
    if (identifier != pstr) {
        doc = GetApplication().getDocument(identifier.c_str());
    }
}
```

关闭的时候也从原来的 `closeDocument(pstr)` 改成了：

```cpp
if (!GetApplication().closeDocument(doc)) {
```

空字符串必须单独挡掉。`getIdentifier("")` 返回的是 `_`，如果空串也走回退，`FreeCAD.closeDocument("")` 会把一个名字叫 `_` 的文档关掉；它本来应该抛 `NameError`。所以条件里带了 `pstr[0] != '\0'`。

## 测试补充

实话说测试补充比修改本身花的时间多得多。

我在 `src/Mod/Test/TestDocument.py` 的 `DocumentBasicCases` 里加了两个回归测试。`testCloseDocumentWithOriginalProposedName` 建一个 `Document-With-Minus`，断言内部名是 `Document_With_Minus`、Label 还是 `Document-With-Minus`，然后按最初传的名字关闭，确认它从 `listDocuments()` 里消失。`testCloseDocumentWithEmptyName` 断言 `closeDocument("")` 抛 `NameError`，并且不会误关 `_` 文档。

我在 macOS arm64 上做了一个最小化的 `FreeCADCmd` 构建来验证：`BUILD_GUI=OFF`，`BUILD_TEST=ON`。未打补丁的树上 `testCloseDocumentWithOriginalProposedName` 刚好复现了 `NameError: Unknown document 'Document-With-Minus'`，打上补丁后两个新测试都过。整个 `TestDocument` 套件 140 个测试只剩下 2 个 error ，原因是裁剪构建里没有 `FreeCADGui` 和 `Show` 模块，和我的改动无关。

值得注意的是其实在我之前已经有三位开发者从事这项工作，但是很遗憾的是他们的 PR 被拒绝了，罪名是其贡献代码的ai嫌疑高。不过这与我无关，我**完全没有使用ai编写这个PR的任何一行代码**，唯一借助的外部工具是个翻译软件。根据仓库要求，我也附上了中文原文。一部分英文的结构优化来自 Gemini-4-Carbon。
