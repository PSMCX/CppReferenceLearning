# 18 智能指针与 RAII

> **学习目标**
> - 深入理解 RAII（资源获取即初始化）——C++ 最重要的资源管理思想；
> - 掌握 `std::unique_ptr`、`std::shared_ptr`、`std::weak_ptr` 的用法与适用场景；
> - 理解引用计数（reference counting）机制与循环引用问题；
> - 能用 `std::make_unique` / `std::make_shared` 安全地创建对象；
> - 建立"不用裸 `new`/`delete`"的现代 C++ 资源管理习惯。

> **约定**：本文用中文讲解，关键术语首次出现时用括号标注英文。所有代码均可直接编译运行；"考点"表示考试常考但工程中未必推荐。

> **前置引用**：本章承接第 10 章析构函数与 RAII 预告、第 11 章移动语义（智能指针可移动、多数不可拷贝）、第 07 章裸 `new`/`delete` 与悬垂指针。异常（第 19 章）下 RAII 的价值最大——本章会提到但不展开异常机制。

---

## 18.1 RAII：C++ 资源管理的核心思想

**RAII**（Resource Acquisition Is Initialization，资源获取即初始化）：把资源的获取绑定到对象的构造、资源的释放绑定到对象的析构，借助**自动变量的确定性析构**来管理资源。

第 10 章的 `Resource` 类示例已经展示过：构造时获取、析构时释放。它的关键优势是——**无论函数是正常返回还是中途抛异常（第 19 章），局部对象都会被析构**，资源都不会泄漏。这就是 RAII 相比"手动 new/delete + 到处记得 delete"的根本优势。

RAII 适用于一切需要"获取-释放配对"的资源：

- 动态内存 → `std::unique_ptr` / `std::shared_ptr`（本章）
- 文件 → `std::fstream`（第 06、20 章）
- 互斥锁 → `std::lock_guard`（第 25 章）
- 容器 → `std::vector`（第 16 章）

> **核心原则**：**让对象为你管理资源，不要手动管理**。这是现代 C++ 区别于 C 的最重要实践之一。

> **出处**：[RAII](https://zh.cppreference.com/w/cpp/language/raii)

---

## 18.2 `std::unique_ptr`：独占所有权

`std::unique_ptr<T>`（`<memory>`）表示对对象的**独占所有权（exclusive ownership）**：同一时刻只有一个 `unique_ptr` 拥有该对象，销毁时自动 `delete`。

```cpp
#include <memory>

std::unique_ptr<int> p = std::make_unique<int>(42);   // C++14
std::cout << *p << '\n';                              // 42
// 无需 delete：p 离开作用域时自动释放
```

特点：

- **不可拷贝，可移动**（第 11 章）——`auto q = std::move(p);` 转移所有权，之后 `p` 为空；
- 零额外开销（通常就是一个裸指针的大小）；
- `std::make_unique<T>(args...)`（C++14）是推荐的创建方式：更安全（避免 `new` 表达式的异常安全问题）、更简洁；
- 管理数组：`std::unique_ptr<T[]>`，但多数场景该用 `std::vector`。

用途：独占资源的默认选择。函数返回动态对象、类成员持有资源等都优先用它。

> **出处**：[std::unique_ptr](https://zh.cppreference.com/w/cpp/memory/unique_ptr)、[std::make_unique](https://zh.cppreference.com/w/cpp/memory/make_unique)

---

## 18.3 `std::shared_ptr`：共享所有权与引用计数

`std::shared_ptr<T>` 表示**共享所有权（shared ownership）**：多个 `shared_ptr` 可指向同一对象，内部用**引用计数（reference counting）**记录拥有者数量，最后一个销毁时释放对象。

```cpp
#include <memory>

std::shared_ptr<int> a = std::make_shared<int>(10);
{
    std::shared_ptr<int> b = a;         // 拷贝，引用计数 +1
    std::cout << *b << '\n';            // 10
}                                        // b 销毁，引用计数 -1
std::cout << *a << '\n';                // a 仍有效，10
// a 销毁时计数归零，对象被释放
```

特点：

- 可拷贝、可移动；拷贝时引用计数增加；
- 引用计数本身有额外开销（控制块、原子操作）；
- `std::make_shared<T>(args...)` 是推荐的创建方式（一次分配、更高效、异常安全）；
- `use_count()` 查看引用计数（调试用）。

用途：确实需要"多个所有者共享同一对象"的场景。能用 `unique_ptr` 就不要用 `shared_ptr`——共享所有权比独占复杂得多。

> **出处**：[std::shared_ptr](https://zh.cppreference.com/w/cpp/memory/shared_ptr)、[std::make_shared](https://zh.cppreference.com/w/cpp/memory/make_shared)

---

## 18.4 `std::weak_ptr` 与循环引用

`std::shared_ptr` 有一个经典陷阱——**循环引用（circular reference）**：两个对象互相持有 `shared_ptr`，引用计数永不为零，对象永远不释放（内存泄漏）。

```cpp
struct Node {
    std::shared_ptr<Node> next;
    std::shared_ptr<Node> prev;      // 互相持有 → 循环引用
};
```

**`std::weak_ptr<T>`** 解决它：它"弱引用"一个由 `shared_ptr` 管理的对象，**不增加引用计数**，因此不参与所有权：

```cpp
struct Node {
    std::shared_ptr<Node> next;
    std::weak_ptr<Node> prev;        // 弱引用，不增加计数
};
```

`weak_ptr` 不保证对象还活着，使用前要"提升"为 `shared_ptr`：

```cpp
if (auto sp = wp.lock()) {           // lock() 成功则对象仍存在
    sp->doSomething();
}
```

典型用途：观察者模式、缓存、父子节点反向引用（父用 `shared_ptr` 持有子，子用 `weak_ptr` 指回父）。

> **出处**：[std::weak_ptr](https://zh.cppreference.com/w/cpp/memory/weak_ptr)

---

## 18.5 三者对比与选用

| 智能指针 | 所有权 | 拷贝 | 开销 | 典型场景 |
| --- | --- | --- | --- | --- |
| `std::unique_ptr` | 独占 | 不可拷贝，可移动 | 极小 | 默认选择，独占资源 |
| `std::shared_ptr` | 共享（引用计数） | 可拷贝 | 控制块 + 原子计数 | 确实需多方共享 |
| `std::weak_ptr` | 弱引用（不计入所有权） | 可拷贝 | 小 | 打破循环引用、观察者 |

选用原则：

1. **默认用 `unique_ptr`**——90% 的动态分配场景它就够了；
2. 确实需要共享时才用 `shared_ptr`；
3. 出现循环引用或需要"非拥有观察"时用 `weak_ptr`；
4. 优先 `std::make_unique` / `std::make_shared` 而非直接 `new`。

> **出处**：[Smart pointers](https://zh.cppreference.com/w/cpp/memory#Smart_pointers)

---

## 18.6 从裸指针迁移到智能指针

第 07 章的裸指针写法应逐步替换：

```cpp
// 旧写法（C 风格，需手动 delete，异常时易泄漏）
T* p = new T;
delete p;

// 现代写法（RAII，自动释放）
auto p = std::make_unique<T>();
```

要点：

- 智能指针是**值语义对象**，本身按值传递/存储，离开作用域自动释放；
- 需要传给"不接管所有权"的函数时，传 `p.get()`（返回裸指针）或传引用；
- 不要从同一个裸指针创建多个智能指针（会重复释放）；
- 优先用容器（`std::vector<T>`）而不是动态数组 + `unique_ptr<T[]>`。

> **出处**：[std::unique_ptr::get](https://zh.cppreference.com/w/cpp/memory/unique_ptr/get)、[Smart pointers](https://zh.cppreference.com/w/cpp/memory#Smart_pointers)

---

## 语法考点 vs 工程实践

| 议题 | 语法上 | 工程中 |
| --- | --- | --- |
| 裸 `new`/`delete` | 合法 | 几乎不用，改用智能指针/容器 |
| `new` 出的裸指针建多个 shared_ptr | 能编译 | 重复释放，绝不能做 |
| 循环引用 | 能编译 | 内存泄漏，用 `weak_ptr` 打破 |
| `shared_ptr` 一把梭 | 合法 | 优先 `unique_ptr`，共享有开销 |
| `p.get()` 传给函数 | 合法 | 只用于不接管所有权的场合 |
| 动态数组 | `new[]` 可用 | 用 `std::vector` 更简单安全 |

---

## 实战小案例：用 unique_ptr 管理资源的类

场景：类成员用 `std::unique_ptr<int>` 持有动态对象，靠 RAII 自动释放，全程不出现裸 `delete`。

```cpp
#include <iostream>
#include <memory>

class Holder {
    std::unique_ptr<int> value_;
public:
    explicit Holder(int n) : value_(std::make_unique<int>(n)) {}
    int get() const { return *value_; }
    void set(int n) { *value_ = n; }
};

int main() {
    Holder h(42);
    std::cout << h.get() << '\n';
    h.set(100);
    std::cout << h.get() << '\n';
}
```

`std::make_unique` 是创建 `unique_ptr` 的推荐方式（异常安全）；`Holder` 离开作用域时成员自动释放，无需手写析构函数（Rule of Zero）。

---

## 陷阱速查：这些代码错在哪？

> 1. `struct N { std::shared_ptr<N> next; }; a->next = b; b->next = a;` —— 循环引用让引用计数永不归零，内存泄漏；把其中一侧改为 `std::weak_ptr<N>`。
> 2. `std::auto_ptr<int> p(new int(1));` —— `auto_ptr` 在 C++11 已弃用、C++17 移除，且拷贝会静默转移所有权；改用 `std::unique_ptr`。
> 3. `T* raw = new T; std::shared_ptr<T> a(raw), b(raw);` —— 从同一裸指针构造两个 `shared_ptr`，各自独立计数且都会释放同一地址，双重释放；只构造一次然后拷贝智能指针。

---

## 本章小结

- RAII 把资源获取绑定到构造、释放绑定到析构，借助自动析构实现确定性、异常安全的资源管理。
- `std::unique_ptr` 独占所有权、不可拷贝可移动、零开销，是默认选择；用 `std::make_unique` 创建。
- `std::shared_ptr` 共享所有权、引用计数，可拷贝；用 `std::make_shared` 创建。
- `std::weak_ptr` 弱引用不增加计数，用于打破循环引用和非拥有观察，使用前用 `lock()` 提升。
- 优先容器和 `unique_ptr`，只在确实需要共享时用 `shared_ptr`；不要从同一裸指针创建多个智能指针。

---

## 阶段项目 · 第 3 步：去掉手写 `delete`

把第 16–17 章项目里所有裸 `new` / `delete` 换成 `std::make_unique`（独占对象）或容器直接存值；确实需要多 ownership 时才用 `std::shared_ptr`，并留意 `weak_ptr` 破环。

**验收**：代码中不再出现手动 `delete`；用 `-fsanitize=address,undefined` 编译运行一遍增删改查与退出流程，无泄漏与越界报告（见第 30 章 30.2）。

---

## 练习

1. 用 `std::make_unique<int>(42)` 创建对象，验证离开作用域后自动释放（可写一个带析构打印的类来观察）。
2. 用 `std::shared_ptr` 让两个变量共享同一对象，打印 `use_count()`，观察拷贝与销毁时计数的变化。
3. 构造一个 `shared_ptr` 的循环引用（两个 Node 互相持有），用 `use_count` 观察为何不释放；改用 `weak_ptr` 后验证修复。
4. 写一个函数接受 `std::unique_ptr<int>` 参数（按值传，需 `std::move`），再写一个只观察不接管所有权的函数（传裸指针或 `get()`），体会所有权的转移与借用。
5. 解释 RAII 为什么能保证"函数抛异常时资源也能释放"（可先凭直觉回答，第 19 章讲异常后回看）。

---

> **本节主要出处汇总**：[RAII](https://zh.cppreference.com/w/cpp/language/raii) · [std::unique_ptr](https://zh.cppreference.com/w/cpp/memory/unique_ptr) · [std::make_unique](https://zh.cppreference.com/w/cpp/memory/make_unique) · [std::shared_ptr](https://zh.cppreference.com/w/cpp/memory/shared_ptr) · [std::make_shared](https://zh.cppreference.com/w/cpp/memory/make_shared) · [std::weak_ptr](https://zh.cppreference.com/w/cpp/memory/weak_ptr)
>
> 内容依据 CppReference 整理，为便于学习做了顺序重排、删减与中文解释；如需权威完整表述请点击上述链接查阅原文。
