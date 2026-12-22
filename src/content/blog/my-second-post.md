---
cover: /images/uuz.webp
title: CPython 贡献日志
description: 一些对 Cpython 官方解释器贡献的介绍
date: 2026-09-07
tags: [随笔,开发]
---

# 何处开始？

和很多人一样，python 是我的白月光语言，我在小学之时第一次接触编程，即是从那一只温和的蟒蛇开始，后来，又和大部分人一样，学习了c语言。我在很长一段时间里是一个没有主见的人，随波逐流做了很多事情；幸运的是，这里面的一部分后来竟演化为了我的爱好，故我并没有因为儿时的怯懦耽误太多。这两门语言陪伴了我很久，后来学了许多，包括 golang ，包括 rust 等等，但是最为亲昵的还是前面二者。当我遇到一个什么项目，“ 为什么不用 python/c 呢？” 我经常如是说。

Cpython 是个聚合二者的仓库，也是一个贡献含金量很高的仓库。那时的我与现在不同，他自卑到了极致，常常为此辗转反侧，极其渴望得到他人的认可；于是他壮着胆，准备为这个伟大的开源项目做些什么，使得自己看起来还有点价值。

## 撞车

在一开始，我其实在处理另一份 issue 。那份议题提出的问题是：XML plist 文件里的 key 标签出现在 dict 容器外部时，解析器没有给出有意义的错误提示，而是直接抛出一个让用户摸不着头脑的 IndexError 。

拿一段不合法的 plist 文件来举例：

```xml
<plist version="1.0">
<key>foo</key>
<string>bar</string>
</plist>
```

在这里，key 直接放在根部，外面没有 dict 包裹。解析器在执行 end_key() 方法时，self.stack 是空的，但代码没有检查这一点就直接访问了 self.stack[-1]，触发了 IndexError 。

我的理解是：解决这个问题的最优方案是在 Lib/plistlib.py 的 _PlistParser 类中，给 end_key() 方法加一个空栈检查——这样之后，遇到不合法的 plist 文件会抛出带行号的 InvalidFileException，而不是让用户看到莫名其妙的 IndexError 。对此我做了如下修改：
```python
def end_key(self):
    if not self.stack:
        raise InvalidFileException("'key' element found outside of a 'dict' at line %d" %
                                   self.parser.CurrentLineNumber)
    # 此处是原有逻辑
```
在对此模块进行修改之后，我提交了我对 Cpython 仓库的第一个 PR：不幸的是，这个PR撞车了——有人在我之前提交了一个改动。对方在 end_key() 里同样加了空栈检查，但使用的是 ValueError，有别于我使用的 InvalidFileException（plistlib 专有的异常类）

**根据先来后到的规则，我的PR被close了。**

不过，实际上我认为在这个问题中 InvalidFileException 的使用要优于 ValueError ：InvalidFileException 是 plistlib 自己定义的异常，继承自 ValueError。用它的好处是调用者可以精确捕获“plist 文件格式错误”，而不需要捕获所有 ValueError。在一致性上，我提供的方案在模块内模块内的表现是其他解析错误都用 InvalidFileException ，且对于可能出现的错误信息提供了包含行号的报错，显然，对于用户更加友好。当然，这些都是后话了，我相信肯定会有更加厉害也更加热心的贡献者会提出我所想象不到的更优秀的方法来优化这个问题；于我而言，这个被关闭的拉取请求或许可以成为别人的参考，这就够了——当然我也有后悔的事情，就像那句话："It wastes the maintainer's time to close the duplicate PR ."

## 文档
一个下午的偶然之间，我看到了 Issue #152798 ："sys.thread_info.lock was changed to 'pymutex' in 3.15, even though _thread.Lock had already switched to PyMutex in 3.14 and 3.13.1"。也就是说，报告者发现了两个不一致：在 Python 3.13.1 / 3.14 和 Python 3.15 中，_thread.Lock 底层实现均是已改用了 PyMutex 的；而在后者的 sys.thread_info.lock 返回值已经修改的情况下，前者的返回值仍是"semaphore"（Linux）或 None（Windows）。

报告者提出这个改动滞后了—— 根据 ta 的意思，_thread.Lock 早在 3.13.1 / 3.14 就已经切到 PyMutex，但 sys.thread_info.lock 直到 3.15 才改；PyMutex 本身底层仍然依赖平台相关的同步原语（POSIX semaphore、pthread_cond + pthread_mutex、Windows CreateSemaphore），所以返回 "pymutex" 反而让它的含义变得模糊，建议把 sys.thread_info.lock 改回原来的值。

乍一看这个 issue 讲的很有道理，但是仔细琢磨一下感觉确实是 nonesense（此处用“确实是”，因为在该 issue 开放期间，我有一位群友对其发表了这样的评价）：在后面看来， sys.thread_info.lock 返回的字符串不是用来“精确描述底层实现”的，而是给用户一个方便调试的粗略标签。它的值不需要随着实现细节的变化而实时更新——尤其是当实现变化发生在补丁版本（3.13.1）时，改一个用户可见的字符串会造成不必要的扰动。

但是鉴于此 issue 已经给出了明确的实现方案，这个改动并无难度，而且我还未删除 fork 的仓库，于是在两三分钟内完成了这个改动并提交 PR 。

PR 在调试之后正常通过了 CI 审核，但是这个看起来 nonsense 的 issue 和我这个直接按照该 issue 实现修改的方案引发了一些来自仓库维护者的讨论。

[Vstinner](https://github.com/vstinner)提出：
- *"Python 3.13 has been released in October 2024. IMO it's now too late to change it."*
- *"If something is done, it should be to only enhance the documentation."*
- *"I prefer the short string 'pymutex' to refer to PyMutex."*

是的，3.13 已经发了，现在改代码太晚——根据他的意思，"pymutex" 是合适的名字，要修改也应该只限于说明文档。

另一位参与者 GalaxySnail 同意了“too late”的判断，但他仍主张 在 3.15 里 revert，恢复到旧值 ：
- *"100% agree. That's why I proposed to revert this change in 3.15."*

然而 Vstinner 明确反对 revert："That's not what I'm saying. I don't suggest a revert."

自然的，兼容性是第一原则：一旦 sys.thread_info.lock 在 3.15 正式发布并返回 "pymutex"，它就成了稳定 API。可能有用户已经基于这个值写了脚本或测试：再改回旧值，就是破坏兼容性。Vstinner 还说，*"sys.thread_info is mostly here to help debugging CPython issues. I don't see why someone would really bother how locks are implemented in Python."*：这个字段是给开发者调试用的，而不是给普通用户做业务逻辑的。既然没人依赖它，也就不需要修正它。

于是，最终被合并的 #153263 只修改了一个文件：Doc/library/sys.rst，而且是只改了 thread_info.lock 那一小段文档。具体修改如下：
```rst
.. attribute:: thread_info.lock

   The name of the lock implementation:

   * ``"semaphore"``: a lock uses a semaphore (Python 3.14 and older)
   * ``"mutex+cond"``: a lock uses a mutex and a condition variable (Python 3.14 and older)
   * ``"pymutex"``: a lock uses the :c:type:`PyMutex` implementation (Python 3.15 and newer)
   * ``None`` if this information is unknown
```
对，只是让文档和代码实际行为保持同步而已。最后我也收到了 PR 被 merge 的通知。

## 还未更新



