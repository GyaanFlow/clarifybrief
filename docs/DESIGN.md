# 🎨 Design

[← All documents](README.md)

How the screens look, why, and what we measured. The styles are in [`style.css`](../frontend/src/style.css).

## 🖍️ The idea: pen ink and a highlighter

| Part | Rule |
| --- | --- |
| Yellow highlighter and serif letters | On the working screens, always the client's exact words |
| Wavy line | The highlighted words are unclear |
| Green, amber, red | Confirmed, Unclear and Missing. Always with a symbol and a word, never colour alone. Amber and red also mark warnings and problems |
| Dark ink | The bar, the first screen and the main button |

The interface uses Bricolage Grotesque and the client's words use Newsreader. Both are open fonts (SIL OFL), served from our own site and cut down to Latin letters, about 34 KB each. Other scripts, such as Hindi, use the device's own font.

## 📱 Every screen size

| Screen | Layout |
| --- | --- |
| Phone | One column. The five steps are at the bottom, within reach of a thumb |
| Tablet | The client's message stays beside the points |
| Computer | Two columns on every step. The message, the exports and the reply stay in view |
| Phone on its side | The top bar scrolls away, to leave room for the content |

![Four phone screens: the first screen, a review, the open menu and the client's page](assets/screen-phones.png)

## 🧭 Menu and pages

The five steps are the work, so they stay in the bar. Everything about the project is one level away, in **Menu**: How it works, Team, Privacy, the documentation, the source code and a way to report a problem. The footer repeats the main links. Each page has its own address, such as `#/how`, and opening one never changes the draft.

## 🔬 What research changed

| Finding | What we did |
| --- | --- |
| Pages that look simple and familiar are rated more beautiful, even after 17 ms ([Tuch et al., 2012](https://research.google.com/pubs/archive/38315.pdf)) | One clear task on the first screen, and a familiar layout |
| Novelty also raises appeal, most of all for service sites; 108 people ([Silvennoinen et al., 2025](https://jyx.jyu.fi/jyx/Record/jyx_123456789_106790)) | One unusual idea, the highlighter, on top of that familiar layout |
| Showing how much of a text is verified helped 81 people tell true from false ([Zhang et al., IJCAI 2026](https://ijcai.org/proceedings/2026/857)) | The counts and the bar above the points |
| Detailed evidence was valued, but cluttered the screen; the authors suggest an overview first ([PaperTrail, 2026](https://arxiv.org/html/2602.21045v1)) | Filter by label, and "Why it is Confirmed" only when a point is selected |
| A label that says "check this" did little; an action to check did more, but only half used it when it was optional ([JCMC, 2026](https://academic.oup.com/jcmc/article/31/3/zmag012/8746865)) | The proof is always visible beside each point, and one tap finds it in the message |
| A blank wait is rated worst, and text with the wait helps; 90 people ([Yin et al., 2025](https://www.mdpi.com/2076-3417/15/12/6717)) | While the AI reads, the client's message stays on the screen and the current step is shown in words |
| Skeletons (grey shapes in place of content) are not always felt as faster: in a test with 136 people they did worse than a spinner ([Viget, 2017](https://www.viget.com/articles/a-bone-to-pick-with-skeleton-screens)) | We use them only for AI answers that take several seconds, and always with words that say what is happening |

These studies guided our choices. They did not test ClarifyBrief.

## 🎬 Movement

| Moment | What moves |
| --- | --- |
| The AI reads the message | A band of highlighter passes over the message, beside grey shapes of the coming points. No words are marked, because nothing is proved yet |
| A review arrives | The highlights are drawn in reading order and the points follow, once |
| The Builder Test or a reply is running | Grey shapes of the plans or changes that are coming |
| Something is finished | A tick draws itself, beside words that say the same |
| Buttons | A small press |

Movement explains a change and then stops; only loading repeats. It uses CSS alone, with no animation library, following [Chrome's guidance on motion](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/motion). After a failure, the form comes back with the reason in view.

## ⚡ Speed

Middle result of five visits on a simulated slow phone (processor 4 times slower, 1.6 Mbps, 150 ms delay), before and after the redesign on 29 December 2026:

| | Before | After |
| --- | ---: | ---: |
| First content on the screen | 0.98 s | 0.48 s |
| Largest content on the screen | 0.98 s | 1.12 s |
| Layout movement (CLS) | 0.000 | 0.002 |
| Download for the first visit | 89 KB | 168 KB |

The fonts are most of the extra download. The bar at the top is part of the first HTML, so it appears before the script. Fallback letters have the same height as the real font, so almost nothing moves.

## ♿ Accessibility

- An automatic check (axe, WCAG 2.2 A and AA) found no problems on 14 screens and states at 9 sizes, from 320 to 1920 pixels wide. `tests/e2e/accessibility.spec.ts` repeats this check for each step and menu page on every pull request, on a computer and a phone size. Automatic checks cannot find everything.
- The main buttons and steps are at least 44 pixels high.
- Everything works with a keyboard, and the bars do not hide the focused control.
- Movement is switched off for people who ask their device for less motion.
