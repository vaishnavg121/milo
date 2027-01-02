---
title: "Hull and varnish"
type: "topic"
private: true
made-by: "AI, from my own chats"
milo-text: "87-a05baabecacc8e8753c6"
---
[[Topics/Wooden boats/Wooden boats|Wooden boats]]

> [!example] In short
> - The left side of the Marigold is sanded and varnished.
> - Three thin coats worked better than one thick coat.
> - The right side still waits for dry weather.

## How it went

It began with old grey paint. I sanded first and varnished a day later. ([[Archive/Claude/Claude main/2031-03-04 Sanding the rowing boat#^m-a1b2c3d4e5|chat]])

The left side is finished, and the right side comes next. ([[Archive/Claude/Claude main/2031-03-05 Varnish for the rowing boat#^m-d4e5f6a7b8|chat]])

## What I learned

### Why varnish wrinkles

> [!example] In short
> - The top of a thick coat dries first and pulls the rest together.

A thick coat dries on top while the bottom stays wet, and that makes the wrinkles. ([[Archive/Claude/Claude main/2031-03-05 Varnish for the rowing boat#^m-c3d4e5f6a7|chat]])

#### From my own work

My three thin coats on the Marigold stayed smooth. ([[Archive/Claude/Claude main/2031-03-05 Varnish for the rowing boat#^m-d4e5f6a7b8|chat]])

1 passage: [[Diary/2031-03#Wednesday, 5 March 2031|5 Mar 2031]]

## Sanding the hull of the Marigold

*[[Diary/2031-03#Tuesday, 4 March 2031|Tuesday, 4 March 2031]]*

I sanded the left side of the Marigold with 120 grit paper, and the old paint came off in long grey curls. ([[Archive/Claude/Claude main/2031-03-04 Sanding the rowing boat#^m-a1b2c3d4e5|chat]])

How the afternoon went:

```mermaid
flowchart TD
  N0(["Old paint on the hull"]):::start
  N1["Sand with 120 grit"]:::step
  N2{{"Bare wood?"}}:::choice
  N3(["Ready for varnish"]):::done
  N0 --> N1
  N1 --> N2
  N2 -->|"yes"| N3
  N2 -->|"no"| N1
  classDef start fill:#2d2440,stroke:#a882ff,stroke-width:2px,color:#ffffff
  classDef step fill:#2a2a2a,stroke:#6e6e6e,stroke-width:1px,color:#e6e6e6
  classDef choice fill:#1a1a1a,stroke:#a882ff,stroke-width:2px,color:#ffffff
  classDef problem fill:#111111,stroke:#d0d0d0,stroke-width:3px,color:#ffffff
  classDef done fill:#6b4fc0,stroke:#6b4fc0,stroke-width:2px,color:#ffffff
```

The hull went back under the sander until only bare wood was left.

> [!example] Result
> The left side is bare wood now. ([[Archive/Claude/Claude main/2031-03-04 Sanding the rowing boat#^m-b2c3d4e5f6|chat]])

## Three thin coats of varnish

*[[Diary/2031-03#Wednesday, 5 March 2031|Wednesday, 5 March 2031]]*

Claude suggested three thin coats instead of one thick coat, because a thick coat wrinkles while it dries. ([[Archive/Claude/Claude main/2031-03-05 Varnish for the rowing boat#^m-c3d4e5f6a7|chat]])

| Coat | Drying time |
| --- | --- |
| First | 12 hours |
| Second | 12 hours |
| Third | 24 hours |

### What I chose

- Three coats with a soft brush
- A light sanding between the coats

([[Archive/Claude/Claude main/2031-03-05 Varnish for the rowing boat#^m-d4e5f6a7b8|chat]])

> [!quote] Still open
> - [ ] Buy two more sheets of 240 grit paper.
> - [ ] Varnish the right side on a dry day.

> [!quote] Links
> **Pull requests and issues**
> - [Oar rack for the Marigold](https://github.com/example/marigold/pull/7), merged
>
> **Docs and tools**
> - [Varnish data sheet](https://example.com/varnish)

## My notes
