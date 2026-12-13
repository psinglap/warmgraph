# Hacker News submission template (structure only)

HN is text only; no image. There is no posting API: the person submits from a prefilled link
`https://news.ycombinator.com/submitlink?u=<url-encoded URL>&t=<url-encoded title>` and posts the first comment.

```
Title: [Show HN: ]<what it is, plain and technical, ≤ 80 chars>
URL:   <the thing itself: repo, tool, calculator, blog>

First comment (the poster rewrites it in their own words):
I'm on the <company> team; we build <product>.

<Why we built it: the problem, one or two sentences.>

<How it works: two to four concrete sentences.>

<Limits: what it doesn't do yet, said plainly.>

<What feedback we want: one specific ask.>
```

Comment on a live thread:
```
<Answer the question asked, with specifics.>
<If the product is mentioned: "Disclosure: I work at <company>.">
```
Checks before submitting: not submitted recently (HN Algolia), last company submission ≥ 1 week ago, no upvote asks anywhere.
