---
title: Fastfetch 贡献日志
description: 备赛CCPC过程中感觉自己对于c语言的理解更上一层楼，遂找到著名的c语言仓库Fastfetch修掉一个只有 UBSan 才会现形的未定义行为。
date: 2026-12-19
tags: [随笔, 开发]
cover: /images/fastfetch.webp
---

## 起因

这是个c语言的对性能要求极为苛刻的仓库。参与此仓库只有一点点很简单的念头，一是我喜爱高性能，二是我那时在准备 CCPC （ 中国大学生程序设计竞赛 ），碰巧一直在做一些关于c语言的工作。


## 简要

tldr：[PR #2791](https://github.com/fastfetch-cli/fastfetch/pull/2791) · [issue #2789](https://github.com/fastfetch-cli/fastfetch/issues/2789)，涉及的核心文件 `src/common/impl/base64.c`

fastfetch 是一个用 C 写的系统信息工具，25k+ stars。其中在 `ffBase64EncodeRaw()` 里有这么一行：

```c
uint32_t n = *(uint32_t*) str;
```

`str` 每轮循环会前进 3 字节，所以从第二轮开始，它的地址就不是 4 的倍数了。把一个这样的指针强转成 `uint32_t*` 再解引用，按 C 标准（C23 6.3.2.3p7）属于未定义行为：标准要求转换后的指针按目标类型的对齐要求正确对齐。

在 x86_64 和 aarch64 上这种访问硬件能容忍，所以平时一点问题都没有，输出正确、测试全过。但拿 UBSan 编一遍就露馅了：

```text
src/common/impl/base64.c:10:22: runtime error: load of misaligned address
0x... for type 'uint32_t' (aka 'unsigned int'), which requires 4 byte alignment
```

注意到测试终止且退出码 134，`ctest` 的 21 个测试里 20 个绿，`test-base64` 挂。

据我推测一直没人发现的缘故是循环要跑到第二轮才会踩到，而 `ends = str + (size - size % 3)` 意味着输入至少得有 6 字节。`tests/base64.c` 里 26 个编码用例中只有 `rfc4648-foobar`（6b）和 `kitty-animation-frame`（95b）会走到那里，运行时真正会经过这个函数的也只有图片 logo 那条路（iTerm 协议和 kitty-direct），ASCII logo 和其他模块都不走它。

## 我的改法

根据更加合理的写法，把强转换成 `memcpy`：

```c
uint32_t n;
memcpy(&n, str, sizeof(n));
```

读进一个局部 `uint32_t` 后源地址就不必对齐了，局部变量本身由编译器保证对齐。仓库本身最注重的性能也不会掉：因为 `sizeof(n)` 是编译期常量，`-O2` 下 `memcpy` 会被内联展开成一条 load。arm64 上 `clang -O2 -S` 看输出可以发现两种写法都是一条 `ldr w0, [x0]`。测试结果亦是如此。

当然，逐字节读当然也对，但 `-O2` 下一条 load 会变成七条指令；而另一种写法给源地址加 `alignas` 就更别想了，指针是调用方传进来的 `const char*`。`memcpy` 反正是这个仓库处理未对齐缓冲区本来就用的写法，`src/common/android/binder.h` 里的 `ffBinderReadU32()` 那几处已经有先例。

测试发现 UBSan 构建改之前 abort，改之后 `All tests passed!`，`ctest` 21/21；普通 release 构建也是 21/21；`fastfetch` 和 `fastfetch --format json` 都能正常退出。并没有加任何新测试，现有的 `rfc4648-foobar` 在 UBSan 下已经能抓到这个了。

## 附录

[#2789](https://github.com/fastfetch-cli/fastfetch/issues/2789)

> ### Description
>
> `src/common/impl/base64.c:10` reads a `uint32_t` through a pointer cast:
>
> ```c
> uint32_t n = *(uint32_t*) str;
> ```
>
> `str` advances by 3 bytes per iteration (`base64.c:17`), so from the second iteration on its address is not a multiple of 4. Casting such a pointer to `uint32_t*` and dereferencing it is undefined behavior: the standard requires a pointer converted to a type to be correctly aligned for that type (C23 6.3.2.3p7)
>
> Verified on macOS 27.0.1 / arm64 (apple m5): a UBSan build aborts while a normal build passes. I have not tested this on a strictly aligned architecture such as SPARC, where I would expect a SIGBUS rather than the silent success seen on x86_64 and aarch64
>
> ### Reproduction
>
> Run against the unmodified `dev` tree at 825866d:
>
> ```sh
> cmake -B build-ubsan -DBUILD_TESTS=On -DCMAKE_BUILD_TYPE=Debug \
>       -DCMAKE_C_FLAGS="-fsanitize=undefined -fno-sanitize-recover=all"
> cmake --build build-ubsan -j
> ./build-ubsan/fastfetch-test-base64
> ```
>
> ```text
> src/common/impl/base64.c:10:22: runtime error: load of misaligned address
> 0x... for type 'uint32_t' (aka 'unsigned int'), which requires 4 byte alignment
> ```
>
> exit status 134. `ctest` reports 20 of 21 tests passing, with `test-base64` the only failure. The abort happens on the `rfc4648-foobar` case, the first one whose input reaches 6 bytes. The trigger is the loop body running a second iteration, and `ends = str + (size - size % 3)` (`base64.c:8`) means that only happens once the input is at least 6 bytes long. The 4-byte and 5-byte cases before it do not trigger. Of the 26 encoding cases, only `rfc4648-foobar` (6 bytes) and `kitty-animation-frame` (95 bytes) reach 6 bytes, which I suspect is likely why this went unnoticed for so long
>
> ### Impact
>
> `ffBase64EncodeRaw` is only reachable through the image logo path (`src/logo/image/image.c:47` for the iTerm protocol and `src/logo/image/image.c:363` for kitty-direct). ASCII logos and every other module are unaffected
>
> ### Proposed change
>
> 2 files:
>
> 1. `src/common/impl/base64.c`: replace the cast with a copy through `memcpy` into a local `uint32_t`:
>
>    ```c
>    uint32_t n;
>    memcpy(&n, str, sizeof(n));
>    ```
>
>    the source address no longer needs to be 4-byte aligned, and `n` is a local so its address is. Nothing else in the function changes; `FF_READ_BE(n)` on the next line still handles the byte order. This form is also already used in several places in this repository
>
> 2. `CHANGELOG.md`: a `Bugfixes:` entry under `# Unreleased`.
>
> No new test is needed either: the existing `rfc4648-foobar` case is the first one that reaches 6 bytes, so it already catches this under UBSan
>
> ### Why `memcpy` and not something else
>
> Three options, two of which I benchmarked:
>
> - **Read byte by byte, as `kostya/benchmarks` originally does.** Correct, but at `-O2` it turns one load into seven instructions (three `ldrb`, two shifts, two `orr`). `base64.c` is benchmark-derived and this loop is hot, so that is a regression
> - **`alignas` on the source.** The source is a caller-supplied `const char*`; this function cannot control its alignment
> - **`memcpy`.** This is what the codebase already does for the same situation, and it costs nothing at `-O2` because `sizeof(n)` is a compile-time constant, so the call is expanded to a single load
>
> ### Cost
>
> Nothing measurable. `clang -O2 -S` on both forms produces the same single 32-bit load on arm64. On 64 MiB of input, alternating runs: 13.20 ms for the cast and 13.18 ms for `memcpy`, which is within noise
>
> ### Prior art in this repository
>
> The proposed form is an existing convention here, not a new style:
>
> - `src/common/android/binder.h:181`, `:189`, `:197`: `ffBinderReadU32()`, `ffBinderReadI32()` and `ffBinderReadU64()` all read a fixed-width integer out of a possibly unaligned buffer through `memcpy` into a local.
> - `src/detection/displayserver/linux/wayland/wayland.h:72`: `ffWaylandGenerateIdFromName()` does the same, with a `const char*` source and a `uint64_t` local.
> - `src/common/impl/smbios.c:227`: copies out of a `const uint8_t*` at a computed offset.
>
> There is also precedent for treating this class of report as a bug even without a user-visible symptom:
>
> - #2695 and #2696 (both merged 2026-10-31) were filed and fixed on the basis of UBSan reports. #2696 quotes the sanitizer output the same way this report does.
> - #2265 (merged 2026-04-09) fixes undefined behavior with no visible failure.
> - #2716 and #2722 (merged 2026-11-12 and 2026-11-14) exist solely to remove undefined behavior from `<ctype.h>` calls, again with no user-visible symptom
>
> I can send a PR against `dev` if this is considered worth fixing

PR 提在 [#2791](https://github.com/fastfetch-cli/fastfetch/pull/2791)。[CarterLi](https://github.com/CarterLi) 在没有发表 lgtm 的情况下直接 merge 了此 PR。
