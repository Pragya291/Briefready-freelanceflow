from __future__ import annotations
import re
from app.schemas.brief import Evidence, Finding, Deliverable, Question, Brief

def ev(text, a, b):
    return Evidence(quote=text[a:b], start=a, end=b)

# Exact phrase patterns, not inferred implementations.
FEATURES = [
 ("website", r"\b(?:website|web site|web app|web application|landing page|portfolio site)\b"),
 ("application", r"\b(?:mobile app(?:lication)?|android app|ios app|desktop app(?:lication)?|saas platform|dashboard)\b"),
 ("commerce", r"\b(?:e[- ]?commerce|online store|shopping cart|checkout|product catalog(?:ue)?|product listings?|inventory)\b"),
 ("booking", r"\b(?:online booking|appointment booking|reservations?|booking system|appointments?)\b"),
 ("authentication", r"\b(?:login|log in|sign[- ]?in|sign[- ]?up|registration|authentication|user accounts?)\b"),
 ("payment", r"\b(?:payments?|payment gateway|stripe|razorpay|paypal)\b"),
 ("communication", r"\b(?:contact form|whatsapp(?: integration)?|email notifications?|chat|messaging|sms notifications?)\b"),
 ("content", r"\b(?:blog|photo gallery|menu page|about page|contact page|home page|homepage|faq page|product page|services page|[0-9]+ pages?)\b"),
 ("reporting", r"\b(?:analytics|report(?:ing|s)?|export(?: to pdf| to csv)?|search|filter(?:s|ing)?)\b"),
 ("administration", r"\b(?:admin dashboard|admin panel|role[- ]based access|manage users|staff dashboard)\b"),
 ("platform", r"\b(?:react|next\.js|typescript|python|fastapi|supabase|firebase|wordpress|shopify|flutter)\b"),
 ("accessibility", r"\b(?:mobile[- ]friendly|responsive (?:design|layout)|screen reader support|keyboard navigation)\b"),
 ("integration", r"\b(?:google maps|calendar integration|api integration|social media integration|ai assistant|recommendation engine)\b"),
]
VAGUE = [
 ("design", r"\b(?:modern|professional|beautiful|premium|simple|clean|minimal|attractive|like [A-Z][\w-]+)\b", "What visual references, branding, or design criteria should we follow?"),
 ("timeline", r"\b(?:asap|urgent(?:ly)?|quickly|soon|at the earliest|next week|next month)\b", "What is the exact delivery date and time zone?"),
 ("performance", r"\b(?:fast|high performance|scalable|secure|robust|optimized)\b", "What measurable performance, security, or scale criteria are required?"),
 ("scope", r"\b(?:advanced|basic|complete system|all features|user[- ]friendly|easy to use|similar to)\b", "Which exact functions and acceptance criteria define completion?"),
 ("budget", r"\b(?:cheap|affordable|low[- ]budget|reasonable budget|budget[- ]friendly)\b", "What is the maximum budget and currency?"),
]
NEG = re.compile(r"\b(?:no|not|without|exclude|excluding|excluded|don't|do not|does not|will not include|won't include|never|not required|not needed|not necessary|not included|not in scope|outside(?: of)? the scope|explicitly out of scope|out of scope)\b",re.I)
LEAD_NEG = re.compile(r"\b(?:exclude|excluding|without|no|not included|will not include|does not include|do not include|won't include|don't include|out of scope)\b",re.I)
TRAILING_NEG = re.compile(r"\b(?:(?:is|are|will be|should be)\s+)?(?:explicitly\s+)?(?:out of scope|not in scope|outside(?: of)? the scope|not included|excluded|not required|not needed|not necessary|will not be included|won't be included)\b",re.I)
CLIENT_PROVIDED = re.compile(r"\b(?:client\s+will\s+provide|client\s+provides?|provided\s+by\s+(?:the\s+)?client|client[- ]supplied)\b",re.I)
CLIENT_PROVIDED_LEAD = re.compile(r"^\s*(?:the\s+)?client\s+(?:will\s+provide|provides?|supplies?)\b|\b(?:provided\s+by\s+(?:the\s+)?client|client[- ]supplied)\b",re.I)
POSITIVE_VERB = re.compile(r"\b(?:build|create|develop|need|want|must|should|include|require|implement|add)\b",re.I)
PAGE_VAGUE = re.compile(r"\b(?:not sure|unsure|maybe|might|tbd|to be decided|possibly|don't know|do not know|etc\.?)\b",re.I)
PAGE_LIST_PATTERNS = [
    re.compile(r"\bpages\s*:\s*([^\n.!?;]+)", re.I),
    re.compile(r"\b(?:required\s+pages|pages\s+required|pages\s+needed)\s*(?:are|include|:)\s*([^\n.!?;]+)", re.I),
    re.compile(r"\b(?:have|include|with)\s+([A-Za-z][A-Za-z &/-]*(?:,\s*[A-Za-z][A-Za-z &/-]*)+(?:,?\s+and\s+[A-Za-z][A-Za-z &/-]*)?)\s+pages\b", re.I),
    re.compile(r"\b\d+[- ]page\b[^\n.!?;]{0,60}\(([^)\n]+)\)", re.I),
]
MONTH_NAME = r"(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)"
MONEY = re.compile(r"(?:₹|\$|€|£|INR\s*|USD\s*|Rs\.?\s*)\s*\d[\d,]*(?:\.\d+)?(?:\s*[kK])?|\b\d[\d,]*(?:\.\d+)?\s*(?:rupees|INR|USD|dollars)\b", re.I)
DATE = re.compile(rf"\b(?:\d{{4}}-\d{{2}}-\d{{2}}|\d{{1,2}}[/-]\d{{1,2}}[/-]\d{{2,4}}|\d{{1,2}}\s+{MONTH_NAME}(?:\s+\d{{4}})?|{MONTH_NAME}\s+\d{{1,2}}(?:st|nd|rd|th)?,?(?:\s+\d{{4}})?|(?:in|within)\s+\d+\s+(?:days?|weeks?|months?))\b",re.I)
# Split only at clear punctuation or explicit clause conjunctions; retain offsets.
CLAUSE = re.compile(r"(?:[^\n.!?;]|(?<=\w)\.(?=\w))+(?:[.!?;]|$)")

def _is_excluded(raw: str, match_start: int, match_end: int) -> bool:
    left = raw[:match_start]
    right = raw[match_end:]
    local = re.split(r"\b(?:but|however|and|also)\b", left, flags=re.I)[-1]
    if NEG.search(local[-60:]):
        return True
    lead = LEAD_NEG.search(left)
    if lead:
        between = left[lead.end():]
        if not re.search(r"\b(?:but|however|except)\b", between, re.I) and not POSITIVE_VERB.search(between):
            return True
    right_clause = re.split(r"\b(?:but|however|although|except)\b", right, flags=re.I)[0]
    if TRAILING_NEG.search(right_clause):
        return True
    return False

def analyze(text: str) -> Brief:
    findings: list[Finding] = []
    seen = set()
    def add(status, category, a=None, b=None, *, title=None, description=None, question=None, priority="important"):
        e = ev(text, a,b) if a is not None else None
        label = title or (e.quote.strip().capitalize() if e else category.capitalize())
        key = (status, category, e.start if e else None, e.end if e else None, label.lower())
        if key in seen: return
        seen.add(key)
        findings.append(Finding(id=f"r{len(findings)+1}", status=status, category=category, title=label,
            description=description or ({"confirmed":"Explicitly requested in the source.", "unclear":"The wording needs clarification.", "excluded":"Explicitly excluded in the source.", "missing":"Not specified in the request."}[status]),
            evidence=e, question=question, priority=priority))
    # Detect explicit page lists before sentence/comma splitting (supports "Pages:\nHome, About, ...").
    for pat in PAGE_LIST_PATTERNS:
        for pm in pat.finditer(text):
            raw_list = pm.group(1)
            stripped_list = raw_list.strip(" \t\r\n.!?;,")
            if not stripped_list: continue
            if NEG.search(stripped_list) or PAGE_VAGUE.search(stripped_list): continue
            parts = [p.strip() for p in re.split(r",|\band\b", stripped_list, flags=re.I) if p.strip()]
            if len(parts) < 2: continue
            start = pm.start(1) + raw_list.find(stripped_list)
            end = start + len(stripped_list)
            add("confirmed", "content", start, end, title=f"Pages: {stripped_list}")
    # Parse sentences and commas/conjunctions only for local negation context.
    for sentence in CLAUSE.finditer(text):
        sent_raw = sentence.group()
        sent_stripped = sent_raw.strip(" \t\r\n.!?;")
        if sent_stripped:
            sent_start = sentence.start() + sent_raw.find(sent_stripped)
            sent_end = sent_start + len(sent_stripped)
            # Detect dates at sentence level so commas inside "February 15, 2027" stay intact.
            for m in DATE.finditer(sent_raw):
                add("confirmed","timeline",sentence.start()+m.start(),sentence.start()+m.end(),title="Timing: "+m.group())
            # Keep client-provided asset sentences out of project deliverables.
            if CLIENT_PROVIDED_LEAD.search(sent_raw) and not re.search(r"\b(?:but|however)\b", sent_raw, re.I):
                add("confirmed","client_input",sent_start,sent_end,title=sent_stripped,description="Client-provided material or responsibility (not a freelancer deliverable).")
                continue
        for clause in re.finditer(r"(?:[^,]|(?<=\d),(?=\d))+", sentence.group()):
            raw=clause.group(); base=sentence.start()+clause.start()
            stripped=raw.strip(" \t\r\n.!?;")
            if not stripped: continue
            # Preserve full evidence for a negative claim; narrow to matched phrase otherwise.
            clause_start=base+raw.find(stripped); clause_end=clause_start+len(stripped)
            if CLIENT_PROVIDED.search(raw):
                add("confirmed","client_input",clause_start,clause_end,title=stripped,description="Client-provided material or responsibility (not a freelancer deliverable).")
                continue
            for category, pattern in FEATURES:
                for m in re.finditer(pattern, raw, re.I):
                    left = raw[:m.start()]
                    # Scope negation to the most recent conjunction or short preceding phrase.
                    local = re.split(r"\b(?:but|however|and|also)\b", left, flags=re.I)[-1]
                    right = raw[m.end():]
                    tentative = bool(re.search(r"\b(?:maybe|might|possibly|consider|optional|could|if possible)\b", local[-60:],re.I) or re.match(r"\s*(?:if possible|maybe|optional)",right,re.I))
                    negative = _is_excluded(raw, m.start(), m.end())
                    if negative:
                        add("excluded",category,clause_start,clause_end,title=m.group().capitalize(),description="The source explicitly says this is not required.")
                    elif tentative:
                        add("unclear",category,base+m.start(),base+m.end(),title=m.group().capitalize(),description="Possible or conditional feature, not agreed scope.",question=f"Should {m.group().lower()} be included in the agreed scope?")
                    else:
                        add("confirmed",category,base+m.start(),base+m.end(),title=m.group()[0].upper()+m.group()[1:])
            for category, pattern, q in VAGUE:
                for m in re.finditer(pattern,raw,re.I):
                    add("unclear",category,base+m.start(),base+m.end(),title=f"Define “{m.group()}”",question=q,priority="critical" if category=="timeline" else "important")
            for m in MONEY.finditer(raw):
                add("confirmed","budget",base+m.start(),base+m.end(),title="Budget: "+m.group())
            # Preserve otherwise unmatched explicit action requests as exact source clauses.
            if not any(f.evidence and clause_start<=f.evidence.start<clause_end and f.status in ("confirmed","excluded") for f in findings):
                if re.search(r"\b(?:build|create|develop|need|want|must|should|include|require|implement|add|provide)\b",stripped,re.I) and not NEG.search(stripped) and not any(f.evidence and clause_start<=f.evidence.start<clause_end and f.status=="unclear" for f in findings):
                    add("confirmed","scope",clause_start,clause_end,title=stripped)
    # Contradiction: same explicit item appears as both required and excluded.
    for f in list(findings):
        if f.status=="confirmed" and any(g.category==f.category and g.status=="excluded" and (g.title.lower()==f.title.lower() or f.category=="authentication") for g in findings):
            f.status="unclear"; f.description="The same feature also appears as excluded."; f.question=f"Should {f.title.lower()} be included or excluded?"; f.priority="critical"
    categories={f.category for f in findings if f.status in ("confirmed","excluded","unclear")}
    if not any(f.status=="confirmed" and f.category!="client_input" for f in findings):
        add("missing","scope",title="Project scope",question="What concrete product or deliverable should be built?",priority="critical")
    if "budget" not in categories:
        add("missing","budget",title="Budget",question="What budget and currency have been approved?",priority="critical")
    if "timeline" not in categories:
        add("missing","timeline",title="Deadline",question="What is the delivery date and are there milestones?",priority="critical")
    if not re.search(r"\b(?:target audience|target users|for [\w ]{1,35}(?:customers|students|employees|users)|intended users)\b",text,re.I):
        add("missing","audience",title="Intended users",question="Who will use the product, and what are their main needs?")
    if not re.search(r"\b(?:acceptance criteria|definition of done|success criteria|must pass)\b",text,re.I):
        add("missing","acceptance",title="Acceptance criteria",question="How will the client decide each deliverable is complete?",priority="critical")
    if categories & {"website","commerce","content","booking"}:
        if "content" not in categories:
            add("missing","content",title="Content and pages",question="Which pages and content are needed, and who supplies copy and assets?")
        if not re.search(r"\b(?:host(?:ing|ed)?|domain|deploy(?:ment)?)\b",text,re.I):
            add("missing","hosting",title="Hosting responsibility",question="Who supplies the domain and hosting, and who maintains the site?")
    return build_brief(text,findings,"rule-based", "Rule-based analysis is deterministic and conservative. Review all classifications against the original request.")

def build_brief(text, findings, method, notice):
    # The checklist only derives from confirmed implementation categories, never dates, prices, or client inputs.
    deliverables=[Deliverable(id=f"d{i+1}",title=f.title,requirement_id=f.id) for i,f in enumerate(f for f in findings if f.status=="confirmed" and f.category not in {"budget","timeline","client_input"})]
    priority={"critical":0,"important":1,"optional":2}
    questions=[]; used=set()
    for f in sorted(findings,key=lambda f:priority[f.priority]):
        if f.question and f.question.casefold() not in used:
            used.add(f.question.casefold())
            questions.append(Question(id=f"q{len(questions)+1}",text=f.question,priority=f.priority,finding_id=f.id))
    title=next((f.title for f in findings if f.status=="confirmed" and f.category in {"website","application","scope","commerce"}),"Project brief")
    return Brief(title=title,original_request=text,findings=findings,deliverables=deliverables,questions=questions,method=method,notice=notice)

EXAMPLES=[
 {"name":"Restaurant website","request":"Build a modern restaurant website with online booking, menu page and contact form. Need it ASAP. No payment integration required."},
 {"name":"Portfolio redesign","request":"Create a portfolio website with homepage, about page, photo gallery and contact page. Budget ₹15,000. Deadline 20 January 2027. Must be mobile-friendly."},
 {"name":"Conflicting scope","request":"Build an e-commerce website. Users must have login. No login required. Add product catalogue and checkout. Keep it affordable."},
 {"name":"Mobile app","request":"Develop a mobile app for college students with registration, chat and email notifications. Use Flutter. Deliver within 4 weeks."},
 {"name":"Internal dashboard","request":"Create an admin dashboard with analytics, reports and export to CSV. It should be fast and secure. No payments."},
 {"name":"Booking service","request":"Build a web app with appointment booking, calendar integration and WhatsApp integration. Budget INR 50000."},
 {"name":"Online shop","request":"Create an online store with inventory, product listings, shopping cart and checkout. Use Razorpay. Deadline 2027-02-15."},
 {"name":"AI assistant","request":"Build an AI assistant with chat for employees. Use Python and FastAPI. Must be user-friendly and scalable."},
 {"name":"Landing page","request":"Create a landing page with Google Maps, contact form and mobile-friendly design. No registration."},
 {"name":"Automation project","request":"Implement email notifications and export to CSV for our internal reporting. Deadline within 10 days."}
]
