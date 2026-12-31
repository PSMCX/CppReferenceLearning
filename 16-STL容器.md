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
| `std::multimap<K,V>` / `std::multiset<T>` | `<map>` / `<set>` | 允许重复键的有序映射 / 允许重复元素的有序集合 |
| `std::string_view` | `<string_view>` | C++17：非拥有的只读字符串视图（零拷贝） |
| `std::span<T>` | `<span>` | C++20：非拥有的连续区间视图（了解） |
| `std::list<T>` / `std::deque<T>` | `<list>` / `<deque>` | 链表 / 双端队列 |
| `std::forward_list<T>` | `<forward_list>` | 单向链表，最省空间的链表 |
| `std::stack<T>` | `<stack>` | 容器适配器：后进先出（LIFO） |
| `std::queue<T>` / `std::priority_queue<T>` | `<queue>` | 容器适配器：先进先出（FIFO）/ 优先队列（堆） |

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

**只读视图 `std::string_view`（C++17）**：它只保存"指针 + 长度"，**不拥有字符内存、零拷贝**，最适合作只读函数参数（`substr` 也只返回视图）：

```cpp
#include <iostream>
#include <string>
#include <string_view>

std::string_view prefix(std::string_view sv) { return sv.substr(0, 3); }

int main() {
    std::string s = "hello world";
    std::cout << prefix(s) << '\n';     // hel（未复制 s）
}
```

**关键陷阱**：`std::string_view sv = std::string("tmp").c_str();` —— 临时 `std::string` 在语句结束即销毁，`sv` 立刻悬垂。只有底层字符内存确定比视图活得更久时才用 `string_view`。

**连续区间视图 `std::span<T>`（C++20，了解即可）**：同样不拥有内存，把"指针 + 长度"泛化到任意连续区间，`void sum(std::span<const int> a);` 可同时接收 `std::vector<int>`、`std::array<int, N>` 与 C 数组。

> **出处**：[std::string](https://zh.cppreference.com/w/cpp/string/basic_string)、[std::string_view](https://zh.cppreference.com/w/cpp/string/basic_string_view)、[std::span](https://zh.cppreference.com/w/cpp/container/span)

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

**重复键版本 `std::multimap<K,V>` / `std::multiset<T>`**：允许同一键出现多次；用 `equal_range(key)` 取回该键对应的整个区间（`lower_bound` / `upper_bound` 界定）。例如一个键存多条成绩、一个姓名对应多条记录时就需要它们，而非 `map`。

> **出处**：[std::map](https://zh.cppreference.com/w/cpp/container/map)、[std::unordered_map](https://zh.cppreference.com/w/cpp/container/unordered_map)、[std::set](https://zh.cppreference.com/w/cpp/container/set)、[std::multimap](https://zh.cppreference.com/w/cpp/container/multimap)、[std::multiset](https://zh.cppreference.com/w/cpp/container/multiset)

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

`std::tuple`（`<tuple>`）是 `std::pair` 推广到任意个元素的定长异构容器：

```cpp
#include <tuple>
#include <string>
#include <iostream>

int main() {
    auto t = std::make_tuple(42, std::string("one"), 3.5);
    std::cout << std::get<0>(t) << ' ' << std::get<1>(t) << '\n';  // 下标须是编译期常量

    int id; std::string name;
    std::tie(id, name, std::ignore) = t;      // 批量赋值，std::ignore 跳过第三项
    std::cout << id << ' ' << name << '\n';   // 42 one
}
```

`std::get<i>` 的下标必须是编译期常量；`std::tie` 常用于一次接收函数返回的多个值，配合 C++17 结构化绑定 `auto [id, name, score] = t;` 更简洁（第 05 章提到的"多返回值"即由此实现）。

> **出处**：[Structured binding declaration](https://zh.cppreference.com/w/cpp/language/structured_binding) · [std::tuple](https://zh.cppreference.com/w/cpp/utility/tuple) · [std::tie](https://zh.cppreference.com/w/cpp/utility/tuple/tie)

---

## 16.7 容器选用原则与陷阱

| 需求 | 推荐容器 |
| --- | --- |
| 动态数组、随机访问、尾部增删 | `std::vector` |
| 固定大小、栈上、无扩容 | `std::array` |
| 字符串 | `std::string` |
| 按键查找、需要有序 | `std::map` |
| 按键查找、不需顺序、追求快 | `std::unordered_map` |
| 一个键对应多条记录（允许重复键） | `std::multimap`（集合则 `std::multiset`） |
| 只读遍历字符串、避免拷贝 | `std::string_view`（须保证底层内存活得更久） |
| 只读遍历任意连续区间（C++20） | `std::span<const T>`（了解） |
| 去重、需要有序 | `std::set` |
| 频繁中间插入/删除 | `std::list`（但随机访问慢，优先考虑 vector） |
| 头尾都要高效插删、又要随机访问 | `std::deque`（是 `queue` 的默认底层） |
| 后进先出（撤销栈、表达式求值、DFS） | `std::stack` |
| 先进先出（BFS、任务排队） | `std::queue` |
| 每次取优先级最高元素（堆、Top-K） | `std::priority_queue` |

常见陷阱：

1. **迭代器失效**：`vector` 扩容或删元素后，之前保存的迭代器/引用可能失效——遍历中修改容器要格外小心（详见第 17 章迭代器）。
2. **`map` 的 `operator[]` 默认插入**：只读查询用 `find`。
3. **`vector<bool>` 特化**：行为与一般 `vector<T>` 不同（按位存储），有特殊陷阱，了解即可。

> **出处**：[Container library](https://zh.cppreference.com/w/cpp/container)

---

## 16.8 `vector` 内存模型与扩容机制 ⭐

`vector` 内部是一块**连续分配**的原始内存，需要区分两个概念：

- `size()`：已构造的元素个数；
- `capacity()`：这块内存当前能容纳的元素总数（已分配但未必已构造）。

当 `size() == capacity()` 还要 `push_back` 时，触发**扩容**：分配一块更大的连续内存 → 把旧元素逐个移动（无法移动时拷贝）过去 → 销毁旧内存 → 追加新元素。由于标准库通常按 **1.5～2 倍**增长（具体倍数由实现决定，标准未规定），连续 `push_back` 的均摊复杂度是 O(1)，但**单次扩容可能很慢**。

```cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v;
    std::cout << v.size() << ' ' << v.capacity() << '\n';  // 0 0
    v.reserve(8);                       // 预留 8 个槽位，size 不变
    std::cout << v.size() << ' ' << v.capacity() << '\n';  // 0 8
    for (int i = 0; i < 5; ++i) v.push_back(i);
    std::cout << v.size() << ' ' << v.capacity() << '\n';  // 5 8，未扩容
    v.shrink_to_fit();                  // 请求收缩到 size（非强制）
    std::cout << v.size() << ' ' << v.capacity() << '\n';  // 通常 5 5
}
```

工程要点：

1. **`reserve(n)`**：已知大致元素数量时先预留，避免反复扩容；它只改 `capacity()`，不构造元素，也不改变 `size()`。
2. **扩容使迭代器/指针/引用全部失效**：旧内存被释放，原因见第 17 章迭代器失效规则。
3. **`shrink_to_fit()` 是非绑定请求**：实现可以忽略，不要依赖它保证释放内存；确需彻底释放可用 `std::vector<T>(v).swap(v)`。
4. **`emplace_back(args...)` vs `push_back(x)`**：`emplace_back` 在尾部**原地构造**元素，省一次临时对象的构造与移动；`push_back` 需要先有现成对象。两者在触发扩容时具有相同的失效规则。

> **出处**：[std::vector::capacity](https://zh.cppreference.com/w/cpp/container/vector/capacity) · [reserve](https://zh.cppreference.com/w/cpp/container/vector/reserve) · [shrink_to_fit](https://zh.cppreference.com/w/cpp/container/vector/shrink_to_fit) · [emplace_back](https://zh.cppreference.com/w/cpp/container/vector/emplace_back)

---

## 16.9 序列容器补充与容器适配器（`<stack>` / `<queue>`）⭐

**补充三个序列容器**：

- `std::list<T>`：双向链表，节点分散分配。已持有迭代器时任意位置插删 O(1)，但随机访问 O(n)，且每个节点多两个指针的开销。
- `std::forward_list<T>`：单向链表，比 `list` 更省内存，只支持从头部或给定迭代器之后插入（`push_front` / `insert_after`）。
- `std::deque<T>`：**分段连续**（多块定长数组 + 一张索引表），头尾插删 O(1)、随机访问 O(1)、中间插删 O(n)。它比 `vector` 不那么紧凑，却是 `stack` 和 `queue` 的默认底层。

**容器适配器（container adaptor）**不是独立数据结构，而是**封装已有容器、限制其接口**以实现特定访问规则：

| 适配器 | 头文件 | 访问规则 | 默认底层容器 | 常用操作 |
| --- | --- | --- | --- | --- |
| `std::stack<T>` | `<stack>` | LIFO（后进先出） | `std::deque<T>` | `push` / `top` / `pop` |
| `std::queue<T>` | `<queue>` | FIFO（先进先出） | `std::deque<T>` | `push` / `front` / `back` / `pop` |
| `std::priority_queue<T>` | `<queue>` | 每次取最大（最大堆） | `std::vector<T>` | `push` / `top` / `pop` |

```cpp
#include <iostream>
#include <queue>
#include <stack>

int main() {
    std::stack<int> st;                 // 后进先出
    st.push(1); st.push(2);
    std::cout << st.top() << '\n';      // 2
    st.pop();

    std::queue<int> q;                  // 先进先出
    q.push(1); q.push(2);
    std::cout << q.front() << ' ' << q.back() << '\n';  // 1 2
    q.pop();

    std::priority_queue<int> pq;        // 默认最大堆
    for (int x : {3, 1, 5, 2}) pq.push(x);
    std::cout << pq.top() << '\n';      // 5
    pq.pop();
    std::cout << pq.top() << '\n';      // 3
}
```

要点：

1. **适配器不提供迭代器，不能遍历**——只能按规定的入口/出口取元素；需要遍历时说明该用底层容器而非适配器。
2. **底层容器可替换**：如 `std::stack<int, std::vector<int>>`、`std::priority_queue<int, std::vector<int>, std::greater<int>>`（最小堆，需 `<functional>`）。
3. `pop()` 只删除元素、**不返回**它；要取值须先 `top()`（或 `front()`）再 `pop()`。
4. BFS 用 `std::queue`，堆与 Top-K 问题用 `std::priority_queue`，撤销/回溯用 `std::stack`——都是算法题与工程里的高频工具。

> **出处**：[std::list](https://zh.cppreference.com/w/cpp/container/list) · [std::deque](https://zh.cppreference.com/w/cpp/container/deque) · [std::forward_list](https://zh.cppreference.com/w/cpp/container/forward_list) · [std::stack](https://zh.cppreference.com/w/cpp/container/stack) · [std::queue](https://zh.cppreference.com/w/cpp/container/queue) · [std::priority_queue](https://zh.cppreference.com/w/cpp/container/priority_queue)

---

## 16.10 字符串与数字互转、读整行输入的陷阱 ⭐

**数字 ↔ 字符串**（都在 `<string>`）：

- `std::to_string(x)`：把 `int` / `long` / `double` 等转成 `std::string`，常用于拼接输出；注意 `double` 默认生成 6 位小数，需要精确格式用 `std::ostringstream` 或 C++20 `std::format`（第 20 章）。
- `std::stoi(s)` / `std::stol(s)` / `std::stod(s)`：把字符串转成数值；格式非法抛 `std::invalid_argument`，超出范围抛 `std::out_of_range`（第 19 章）。**它只解析前缀、不校验整串**：`std::stoi("12abc")` 返回 `12` 且不抛异常。要判断是否整串合法，传第二个参数 `size_t* pos` 并检查 `pos == s.size()`，同时也能据此继续解析后半段。

**读整行 `std::getline(std::cin, s)` 与换行陷阱**（初学者第一大坑）：

`>>` 读到空白就停，但**不会消费结尾的换行符 `'\n'`**；而 `std::getline` 一遇到换行就结束。所以 `cin >> x;` 之后直接 `getline(cin, s);`，会立刻读到一个空字符串。

```cpp
#include <iostream>
#include <limits>
#include <string>

int main() {
    int n = std::stoi("42");                       // 字符串 -> 整数
    std::string out = "count=" + std::to_string(n + 1);  // 数字 -> 字符串
    std::cout << out << '\n';                      // count=43

    int age = 0;
    std::cout << "请输入年龄：";
    std::cin >> age;
    // 关键：丢弃 >> 留在缓冲区里的换行符，否则下一句 getline 读到空行
    std::cin.ignore(std::numeric_limits<std::streamsize>::max(), '\n');

    std::string name;
    std::getline(std::cin, name);                  // 读整行，允许含空格
    std::cout << age << ' ' << name << '\n';
}
```

两种稳妥写法：**混用 `>>` 与 `getline` 时，中间必须 `cin.ignore(...)` 清掉残留换行**；或者干脆全用 `getline` 读整行，再用 `std::stoi` / `std::stod` 解析数字。文件输入中的 `getline` 见第 06、20 章，规则一致。

> **出处**：[std::to_string](https://zh.cppreference.com/w/cpp/string/basic_string/to_string) · [std::stoi / std::stod](https://zh.cppreference.com/w/cpp/string/basic_string/stol) · [std::getline](https://zh.cppreference.com/w/cpp/string/basic_string/getline) · [std::basic_istream::ignore](https://zh.cppreference.com/w/cpp/io/basic_istream/ignore)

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

## 实战小案例：成绩管理（vector + map + 结构化绑定）

场景：用 `map` 按姓名存成绩、用 `vector` 指定输出顺序，并用结构化绑定遍历 `map`。

```cpp
#include <iostream>
#include <map>
#include <string>
#include <vector>

int main() {
    std::map<std::string, int> scores;
    scores["Alice"] = 90;
    scores["Bob"] = 85;
    std::vector<std::string> order{"Bob", "Alice"};
    for (const auto& name : order)
        std::cout << name << ": " << scores.at(name) << '\n';
    for (const auto& [name, score] : scores)
        std::cout << "[" << name << "]=" << score << '\n';
}
```

查询用 `at()` 而非 `[]`，避免拼错姓名时悄悄插入一条 0 分记录；`const auto& [name, score]` 是遍历 `map` 时既高效又可读的写法。

---

## 陷阱速查：这些代码错在哪？

> 1. `for (auto it = v.begin(); it != v.end(); ++it) if (*it < 0) v.erase(it);` —— `vector::erase` 使 `it` 及之后迭代器失效，`++it` 是 UB；应写 `it = v.erase(it)`。
> 2. `if (scores["Alice"] > 90) ...` —— `map::operator[]` 在键不存在时会默认插入（对 `int` 是 `0`）；只读查询用 `find()` 或 `at()`。
> 3. `std::vector<int> v(3); std::cout << v[3];` —— 越界访问 `v[3]` 是 UB；不确定下标时使用 `v.at(3)`（越界抛异常）。
> 4. `auto [k, v] = *m.begin(); v = 99;` —— 结构化绑定不带 `&` 时解包的是副本，改 `v` 不会改 `map`；要修改元素须 `auto& [k, v]`。

---

## 本章小结

- STL 容器是存放一组对象的类模板；容器/算法/迭代器分离是 STL 的核心设计。
- `std::vector` 是最常用的动态数组，随机访问快、尾部增删快，中间增删慢。
- `std::string` 本质是标准库容器，现代 C++ 一律优先用它，不用 C 风格字符串。
- `std::array` 固定大小；`map`/`unordered_map` 按键查找；`set` 去重。
- 结构化绑定 `auto [a,b]` 解包 `pair`/`map`/结构体，遍历 `map` 的推荐写法是 `for (const auto& [k,v] : m)`。
- 注意迭代器失效、`map[]` 默认插入等陷阱；按需求选容器，不一律用 `vector`。

---

## 阶段项目：从本章起做一个中型项目

你已经掌握了 STL 容器和算法，具备了写一个「真正能用」的程序的能力。从本章开始，请**自选一个主题**，做一个**中型项目**并持续做下去，边学后面的章节边往里加功能。

**什么样的项目算「中型」？** 参考下面这类规模：功能完整（能增删改查）、数据量非玩具级、需要用类来组织、最终能拆成多个源文件/头文件并用 CMake 构建。

- **选题方向示例**（仅作启发，请自定）：图书管理、座位预约、通讯录、学生成绩、记账本、待办事项……
- **建议起步**：先用控制台 + `std::vector` / `std::map` 实现核心功能（数据的增删改查），界面与持久化留到后面章节逐步补。

**贯穿路线（每章前进一步，最终交付一个分文件 + 持久化 + 异常安全 + CMake 构建的程序）**：

| 步骤 | 章节 | 增加的能力 |
| --- | --- | --- |
| 第 1 步 | 16（本章） | 控制台增删改查、列出全部 |
| 第 2 步 | 17 | 按条件筛选 + 排序 |
| 第 3 步 | 18 | 裸 `new` 换成 `unique_ptr` / `shared_ptr`，去掉手动 `delete` |
| 第 4 步 | 19 | 非法输入走异常路径并捕获 |
| 第 5 步 | 20 | 文件持久化（启动读、退出写） |
| 第 6 步 | 21 | 拆 `include/` + `src/`，CMake 构建 |
| 可选 | 25 | 后台线程定时保存或统计（TSan 无报告） |

---

## 练习

1. 用 `std::vector<int>` 存 1~10，用范围 `for` 求和，再用 `push_back` 增加元素后打印 `size()`。
2. 用 `std::string` 实现：输入一句话，统计其中的空格数（提示：范围 `for` 遍历字符）。
3. 用 `std::map<std::string, int>` 统计一段文本中每个单词出现次数，用结构化绑定遍历打印。
4. 用 `auto [x, y]` 解包一个 `Point` 结构体和一个 `std::pair`，说明结构化绑定比手写 `p.first` / `p.second` 好在哪里。
5. 比较 `std::map` 与 `std::unordered_map`：各插入几组键值，遍历观察顺序差异，说明为何两者查找复杂度不同。

---

> **本节主要出处汇总**：[Containers library](https://zh.cppreference.com/w/cpp/container) · [std::vector](https://zh.cppreference.com/w/cpp/container/vector) · [std::string](https://zh.cppreference.com/w/cpp/string/basic_string) · [std::array](https://zh.cppreference.com/w/cpp/container/array) · [std::map](https://zh.cppreference.com/w/cpp/container/map) · [std::unordered_map](https://zh.cppreference.com/w/cpp/container/unordered_map) · [std::set](https://zh.cppreference.com/w/cpp/container/set) · [std::multimap](https://zh.cppreference.com/w/cpp/container/multimap) · [std::multiset](https://zh.cppreference.com/w/cpp/container/multiset) · [std::string_view](https://zh.cppreference.com/w/cpp/string/basic_string_view) · [std::span](https://zh.cppreference.com/w/cpp/container/span) · [Structured binding](https://zh.cppreference.com/w/cpp/language/structured_binding)
>
> 内容依据 CppReference 整理，为便于学习做了顺序重排、删减与中文解释；如需权威完整表述请点击上述链接查阅原文。
