# Expand a trailing :is(...) in CSS selectors so the browser can bucket rules by class/id/tag.
# "P :is(A, B)S" -> "P A S, P B S", each padded with :not(#mst-x) / :not(.mst-x) / :not(mst-x)
# so its specificity equals the original (max of the :is arguments).
import re, sys

def split_top(s, sep=','):
    out, depth, cur, q = [], 0, '', None
    for ch in s:
        if q:
            cur += ch
            if ch == q: q = None
            continue
        if ch in '"\'': q = ch; cur += ch; continue
        if ch in '([': depth += 1
        elif ch in ')]': depth -= 1
        if ch == sep and depth == 0:
            out.append(cur); cur = ''
        else:
            cur += ch
    out.append(cur)
    return out

def specificity(sel):
    """(ids, classes, types) of a selector (complex, no list)."""
    a = b = c = 0
    i = 0; s = sel
    while i < len(s):
        ch = s[i]
        if ch == '#':
            a += 1; i += 1
            while i < len(s) and re.match(r'[\w-]', s[i]): i += 1
        elif ch == '.':
            b += 1; i += 1
            while i < len(s) and re.match(r'[\w-]', s[i]): i += 1
        elif ch == '[':
            b += 1; d = 1; i += 1
            while i < len(s) and d:
                if s[i] == '[': d += 1
                elif s[i] == ']': d -= 1
                i += 1
        elif ch == ':':
            if s.startswith('::', i):
                c += 1; i += 2
                while i < len(s) and re.match(r'[\w-]', s[i]): i += 1
                if i < len(s) and s[i] == '(':
                    j = match_paren(s, i); i = j + 1
                continue
            i += 1
            m = re.match(r'[\w-]+', s[i:]); name = m.group(0) if m else ''
            i += len(name)
            if i < len(s) and s[i] == '(':
                j = match_paren(s, i); inner = s[i + 1:j]; i = j + 1
                if name in ('is', 'not', 'has', 'matches'):
                    best = max((specificity(x.strip()) for x in split_top(inner)), default=(0, 0, 0))
                    a += best[0]; b += best[1]; c += best[2]
                elif name == 'where':
                    pass
                elif name in ('nth-child', 'nth-last-child') and ' of ' in inner:
                    b += 1
                    best = max((specificity(x.strip()) for x in split_top(inner.split(' of ', 1)[1])), default=(0, 0, 0))
                    a += best[0]; b += best[1]; c += best[2]
                else:
                    b += 1
            else:
                if name in ('before', 'after', 'first-line', 'first-letter', 'selection', 'placeholder', 'marker'):
                    c += 1  # legacy single-colon pseudo-elements
                else:
                    b += 1
        elif re.match(r'[a-zA-Z]', ch) and (i == 0 or s[i - 1] in ' >+~(,'):
            c += 1
            while i < len(s) and re.match(r'[\w-]', s[i]): i += 1
        elif ch == '*':
            i += 1
        else:
            i += 1
    return (a, b, c)

def match_paren(s, i):
    d = 0; q = None
    for j in range(i, len(s)):
        ch = s[j]
        if q:
            if ch == q: q = None
            continue
        if ch in '"\'': q = ch; continue
        if ch == '(': d += 1
        elif ch == ')':
            d -= 1
            if d == 0: return j
    raise ValueError('unbalanced ' + s)

def last_compound_start(sel):
    """Index where the rightmost compound selector starts."""
    d = 0; q = None; last = 0
    for j, ch in enumerate(sel):
        if q:
            if ch == q: q = None
            continue
        if ch in '"\'': q = ch; continue
        if ch in '([': d += 1
        elif ch in ')]': d -= 1
        elif d == 0 and ch in ' >+~':
            last = j + 1
    return last

def pad(diff):
    a, b, c = diff
    return ':not(#mst-x)' * a + ':not(.mst-x)' * b + ':not(mst-x)' * c

def expand_one(sel):
    sel = sel.strip()
    k = last_compound_start(sel)
    prefix, comp = sel[:k], sel[k:]
    if not comp.startswith(':is('):
        return [sel]
    j = match_paren(comp, 3)
    inner, suffix = comp[4:j], comp[j + 1:]
    args = [x.strip() for x in split_top(inner)]
    if any(not x for x in args):
        return [sel]
    # Each argument goes into a single-argument :where() (bucketed by Chrome, keeps the
    # ":is(A B)" meaning where A may sit above the prefix), then padding gives back exactly
    # the original specificity (the largest of the arguments).
    specs = [specificity(x) for x in args]
    top = max(specs)
    out = []
    for x, sp in zip(args, specs):
        for y in expand_one(x):
            ysp = specificity(y)
            if ysp == top and not last_compound_start(y):
                out.append(prefix + y + suffix)
            else:
                out.append(prefix + ':where(' + y + ')' + pad(top) + suffix)
    return out

def transform_prelude(prelude):
    sels = split_top(prelude)
    out = []
    changed = False
    for s in sels:
        lead = s[:len(s) - len(s.lstrip())]
        e = expand_one(s)
        if e != [s.strip()]: changed = True
        out.extend(e)
    if not changed:
        return prelude, False
    return ',\n'.join(out), True

def transform_css(css):
    res = []; i = 0; n = len(css); count = 0
    buf = ''
    while i < n:
        if css.startswith('/*', i):
            j = css.index('*/', i) + 2; buf += css[i:j]; i = j; continue
        ch = css[i]
        if ch in '"\'':
            j = i + 1
            while css[j] != ch:
                if css[j] == '\\': j += 1
                j += 1
            buf += css[i:j + 1]; i = j + 1; continue
        if ch == '{':
            # buf holds a prelude (since last ; or } ); split off leading whitespace/comments
            m = re.match(r'(\s*(?:/\*.*?\*/\s*)*)(.*)$', buf, re.S)
            lead, prelude = m.group(1), m.group(2)
            if prelude.lstrip().startswith('@') or re.match(r'^\s*(from|to|\d+%)', prelude):
                res.append(buf + '{'); buf = ''; i += 1; continue
            # declarations block of a style rule: copy until matching }
            new, ch2 = transform_prelude(prelude.rstrip())
            if ch2: count += 1
            trail = prelude[len(prelude.rstrip()):]
            res.append(lead + new + (trail if not ch2 else ' ') + '{')
            buf = ''
            d = 1; i += 1; start = i
            while d:
                c2 = css[i]
                if css.startswith('/*', i): i = css.index('*/', i) + 2; continue
                if c2 in '"\'':
                    j = i + 1
                    while css[j] != c2:
                        if css[j] == '\\': j += 1
                        j += 1
                    i = j + 1; continue
                if c2 == '{': d += 1
                elif c2 == '}': d -= 1
                i += 1
            res.append(css[start:i]); continue
        if ch == '}' or ch == ';':
            res.append(buf + ch); buf = ''; i += 1; continue
        buf += ch; i += 1
    res.append(buf)
    return ''.join(res), count

if __name__ == '__main__':
    for p in sys.argv[1:]:
        s = open(p).read()
        t, c = transform_css(s)
        if c:
            open(p, 'w').write(t)
        print(p, c)
