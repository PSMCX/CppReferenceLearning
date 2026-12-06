# 16 STL 容器

> **学习目标**
> - 理解容器（container）的概念与 STL 的设计思想；
> - 掌握 `std::vector`、`std::string`、`std::array`、`std::map` / `unordered_map`、`std::set` 等常用容器；
> - 正式引入 **`std::string`**（第 06 章只讲 C 风格字符串，本章按"标准库容器"定位）；
> - 正式引入**结构化绑定（structured binding）** `auto [a, b] = ...`，用于解包 `pair` / `map`；
> - 理解容器的选用原则与常见陷阱（迭代器失效、原地分配等概念预告）。

> **约定**：本文用中文讲解，关键术语首次出现时用括号标注英文。所有代码均可直接编译运行；"考点"表示考试常考但工程中未必推荐。

> **前置引用**：本章承接第 14 章模板（容器都是类模板）、第 04/06 章的范围 `for`、第 11 章的移动语义（容器扩容时用移动）。结构化绑定虽依赖 `auto`（第 02 章），但价值在解包容器元素，故放在本章一次讲透；第 02 章对此只给了一行预告。算法（第 17 章）作用于容器，本章只讲容器本身。

---

## 16.1 什么是 STL 容器

**容器（container）**是存放一组对象的数据结构。C++ 标准库提供多种容器，都在 `<容器名>` 头文件中、位于 `std` 命名空间：

| 容器 | 头文件 | 特点 |
| --- | --- | --- |
| `std::vector<T>` | `<vector>` | 动态数组，最常用，随机访问快 |
| `std::array<T, N>` | `<array>` | 固定大小数组，比 C 数组更安全 |
| `std::string` | `<string>` | 字符串（本质是字符容器） |
| `std::map<K,V>` | `<map>` | 有序键值对，红黑树 |
| `std::unordered_map<K,V>` | `<unordered_map>` | 无序键值对，哈希表 |
| `std::set<T>` | `<set>` | 有序不重复集合 |
| `std::list<T>` / `std::deque<T>` | `<list>` / `<deque>` | 链表 / 双端队列 |

STL（Standard Template Library，标准模板库）的核心思想：**容器、算法、迭代器分离**——算法（第 17 章）通过迭代器（第 17 章）操作容器，因此一个算法能作用于多种容器。

> **出处**：[Containers library](https://zh.cppreference.com/w/cpp/container)

---

## 16.2 `std::vector`：最常用的容器

`std::vector<T>` 是**动态数组**：元素连续存储，大小可运行时改变。

```cpp
#include <vector>
#include <iostream>

int main() {
    std::vector<int> v{1, 2, 3};       // 列表初始化
    v.push_back(4);                    // 尾部添加
    std::cout << v.size() << '\n';     // 4
    std::cout << v[2] << '\n';         // 3，随机访问

    for (int x : v) std::cout << x << ' ';   // 范围 for（第 06 章）
}
```

常用操作：

- `v.size()` / `v.empty()`：大小 / 是否为空；
- `v[i]` / `v.at(i)`：下标访问（`at` 做边界检查，越界抛异常）；
- `v.push_back(x)` / `v.pop_back()`：尾插 / 尾删；
- `v.begin()` / `v.end()`：迭代器（第 17 章）；
- `v.clear()`：清空。

**关键特性**：元素连续存储，随机访问 O(1)；尾部插入均摊 O(1)，中间插入/删除 O(n)（要移动后续元素）。扩容时会重新分配内存并复制/移动元素（第 11 章移动语义在这里发挥作用）。

> **出处**：[std::vector](https://zh.cppreference.com/w/cpp/container/vector)

---

## 16.3 `std::string`：作为容器正式引入 ⭐

第 06 章讲的是 C 风格字符串（`char[]` + `'\0'`），那是 C 遗留 + 内存布局话题。**`std::string` 本质是标准库容器**——动态长度的 `char` 序列，负责自己的内存管理，不需要手动算缓冲区、不用担心 `'\0'` 越界。

```cpp
#include <string>
#include <iostream>

int main() {
    std::string s = "hello";          // 从 C 字符串构造
    s += " world";                    // 拼接
    std::cout << s << '\n';           // hello world
    std::cout << s.size() << '\n';    // 11（不含 '\0'）
    std::cout << s[0] << '\n';        // 'h'
}
```

常用操作：`size()`、`empty()`、`s[i]` / `s.at(i)`、`+=`、`substr(pos, len)`、`find()`、`compare()`、与 C 字符串互转（`s.c_str()`）。

**两章分工回顾**：

| | 第 06 章 C 风格字符串 | 本章 `std::string` |
| --- | --- | --- |
| 本质 | `char[]` + `'\0'` 约定 | 标准库容器（类） |
| 内存 | 手动管理，易溢出 | 自动管理，安全 |
| 定位 | 为指针做铺垫的 C 遗留话题 | 与 `vector` 同层次的容器 |

**工程结论**：现代 C++ 中**一律优先用 `std::string`**，不要自己用 `char[]` 和 `strcpy`/`strcat`。第 06 章的 C 风格字符串是为理解内存与指针，不是推荐写法。

> **出处**：[std::string](https://zh.cppreference.com/w/cpp/string/basic_string)、[std::basic_string](https://zh.cppreference.com/w/cpp/string/basic_string)

---

## 16.4 `std::array` 与固定大小容器

`std::array<T, N>` 包装 C 数组，保留固定大小与栈上存储，但提供容器接口与边界检查（`at()`）：

```cpp
#include <array>
std::array<int, 3> a{1, 2, 3};
std::cout << a.size() << '\n';       // 3
// a.at(5);                          // 抛 std::out_of_range
```

它不会像 `std::vector` 那样动态扩容，大小是编译期的一部分。适合大小固定、追求零额外开销的场景。

> **出处**：[std::array](https://zh.cppreference.com/w/cpp/container/array)

---

## 16.5 关联容器：`map` / `unordered_map` / `set`

**`std::map<K,V>`**：有序键值对（按 key 排序），底层红黑树，查找 O(log n)：

```cpp
#include <map>
std::map<std::string, int> scores;
scores["Alice"] = 90;                // 插入 / 修改
scores["Bob"] = 85;
std::cout << scores["Alice"] << '\n'; // 90
```

注意 `scores["不存在的键"]` 会**默认插入**该键（值初始化，对 `int` 就是 `0`），这在只读查询时可能是意外行为——只读查询用 `scores.find(key)`。

**`std::unordered_map<K,V>`**：哈希表，平均 O(1) 查找，但不保证顺序，键需可哈希。

**`std::set<T>`**：有序、不重复的元素集合，底层红黑树，自动去重。

> **出处**：[std::map](https://zh.cppreference.com/w/cpp/container/map)、[std::unordered_map](https://zh.cppreference.com/w/cpp/container/unordered_map)、[std::set](https://zh.cppreference.com/w/cpp/container/set)

---

## 16.6 结构化绑定 `auto [a, b]` ⭐

C++17 的结构化绑定让"解包"复合类型变得简洁。第 02 章只给了一行预告，本节正式讲透。

解包 `pair` / `tuple`：

```cpp
#include <utility>
std::pair<int, std::string> p{1, "one"};
auto [n, word] = p;                  // n=1, word="one"
```

解包 `map` 的键值对（遍历 `map` 时极常用）：

```cpp
#include <map>
std::map<std::string, int> scores{{"Alice", 90}, {"Bob", 85}};
for (const auto& [name, score] : scores) {
    std::cout << name << ": " << score << '\n';
}
```

解包结构体：

```cpp
struct Point { int x, y; };
Point p{3, 4};
auto [x, y] = p;                     // x=3, y=4
```

要点：

- `auto [a, b]` 中的名字数量必须等于被解包对象的"元素"个数（pair 是 2、结构体是非静态成员个数）；
- 默认复制（`auto [...] = obj`），要修改原对象用 `auto& [...] = obj`，只读引用用 `const auto& [...]`；
- 遍历 `map` 时用 `auto& [k, v]`，`k` 是 `const` 键（不能改，否则破坏有序结构），`v` 可改。

结构化绑定让原本冗长的 `it->first` / `it->second` 变得清晰易懂，是遍历 map 的默认写法。

> **出处**：[Structured binding declaration](https://zh.cppreference.com/w/cpp/language/structured_binding)

---

## 16.7 容器选用原则与陷阱

| 需求 | 推荐容器 |
| --- | --- |
| 动态数组、随机访问、尾部增删 | `std::vector` |
| 固定大小、栈上、无扩容 | `std::array` |
| 字符串 | `std::string` |
| 按键查找、需要有序 | `std::map` |
| 按键查找、不需顺序、追求快 | `std::unordered_map` |
| 去重、需要有序 | `std::set` |
| 频繁中间插入/删除 | `std::list`（但随机访问慢，优先考虑 vector） |

常见陷阱：

1. **迭代器失效**：`vector` 扩容或删元素后，之前保存的迭代器/引用可能失效——遍历中修改容器要格外小心（详见第 17 章迭代器）。
2. **`map` 的 `operator[]` 默认插入**：只读查询用 `find`。
3. **`vector<bool>` 特化**：行为与一般 `vector<T>` 不同（按位存储），有特殊陷阱，了解即可。

> **出处**：[Container library](https://zh.cppreference.com/w/cpp/container)

---

## 语法考点 vs 工程实践

| 议题 | 语法上 | 工程中 |
| --- | --- | --- |
| C 风格字符串 vs `std::string` | 都能表示字符串 | 一律用 `std::string`，安全省心 |
| `v[i]` vs `v.at(i)` | 都合法 | 确定不越界用 `[]`，不确定用 `at` 抛异常 |
| `map[key]` 只读查询 | 会默认插入 | 用 `find` 避免意外插入 |
| 遍历 map 用 `it->first/second` | 合法 | 用结构化绑定 `auto& [k,v]`，可读性更好 |
| 遍历中删除元素 | 易迭代器失效 | 用算法或遵循容器的删除写法（第 17 章） |
| 什么容器都装 `vector` | 能编译 | 按键查找选 map/unordered_map，复杂度差别大 |

---

## 本章小结

- STL 容器是存放一组对象的类模板；容器/算法/迭代器分离是 STL 的核心设计。
- `std::vector` 是最常用的动态数组，随机访问快、尾部增删快，中间增删慢。
- `std::string` 本质是标准库容器，现代 C++ 一律优先用它，不用 C 风格字符串。
- `std::array` 固定大小；`map`/`unordered_map` 按键查找；`set` 去重。
- 结构化绑定 `auto [a,b]` 解包 `pair`/`map`/结构体，遍历 `map` 的推荐写法是 `for (const auto& [k,v] : m)`。
- 注意迭代器失效、`map[]` 默认插入等陷阱；按需求选容器，不一律用 `vector`。

---

## 练习

1. 用 `std::vector<int>` 存 1~10，用范围 `for` 求和，再用 `push_back` 增加元素后打印 `size()`。
2. 用 `std::string` 实现：输入一句话，统计其中的空格数（提示：范围 `for` 遍历字符）。
3. 用 `std::map<std::string, int>` 统计一段文本中每个单词出现次数，用结构化绑定遍历打印。
4. 用 `auto [x, y]` 解包一个 `Point` 结构体和一个 `std::pair`，说明结构化绑定比手写 `p.first` / `p.second` 好在哪里。
5. 比较 `std::map` 与 `std::unordered_map`：各插入几组键值，遍历观察顺序差异，说明为何两者查找复杂度不同。

---

> **本节主要出处汇总**：[Containers library](https://zh.cppreference.com/w/cpp/container) · [std::vector](https://zh.cppreference.com/w/cpp/container/vector) · [std::string](https://zh.cppreference.com/w/cpp/string/basic_string) · [std::array](https://zh.cppreference.com/w/cpp/container/array) · [std::map](https://zh.cppreference.com/w/cpp/container/map) · [std::unordered_map](https://zh.cppreference.com/w/cpp/container/unordered_map) · [std::set](https://zh.cppreference.com/w/cpp/container/set) · [Structured binding](https://zh.cppreference.com/w/cpp/language/structured_binding)
>
> 内容依据 CppReference 整理，为便于学习做了顺序重排、删减与中文解释；如需权威完整表述请点击上述链接查阅原文。
