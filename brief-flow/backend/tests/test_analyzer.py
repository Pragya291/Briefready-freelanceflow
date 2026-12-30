import os, unittest
from app.services.analyzer import analyze, EXAMPLES
from app.schemas.brief import Brief

class AnalyzerTests(unittest.TestCase):
    def status(self,text,category,status): return [f for f in analyze(text).findings if f.category==category and f.status==status]
    def test_website(self): self.assertTrue(self.status("Build a website","website","confirmed"))
    def test_booking(self): self.assertTrue(self.status("Need online booking","booking","confirmed"))
    def test_modern(self): self.assertTrue(self.status("Modern website","design","unclear"))
    def test_asap(self): self.assertTrue(self.status("Build a website ASAP","timeline","unclear"))
    def test_budget_missing(self): self.assertTrue(self.status("Build a website","budget","missing"))
    def test_budget_exact(self): self.assertEqual(self.status("Build a site. Budget ₹15,000.","budget","confirmed")[0].evidence.quote,"₹15,000")
    def test_budget_not_missing(self): self.assertFalse(self.status("Budget INR 5000. Build a website.","budget","missing"))
    def test_timeline_exact(self): self.assertTrue(self.status("Website deadline 2027-01-20","timeline","confirmed"))
    def test_timeline_missing(self): self.assertTrue(self.status("Build a website","timeline","missing"))
    def test_relative_timing(self): self.assertTrue(self.status("Build a website within 2 weeks","timeline","confirmed"))
    def test_payment_exclusion(self): self.assertTrue(self.status("Build a website. No payment integration.","payment","excluded"))
    def test_no_excluded_deliverable(self): self.assertFalse(any("payment" in d.title.lower() for d in analyze("Website. No payments.").deliverables))
    def test_contradiction(self): self.assertTrue(self.status("Need login. No login required.","authentication","unclear"))
    def test_signin_contradiction(self): self.assertTrue(self.status("No login needed. Users must sign in.","authentication","unclear"))
    def test_no_contradiction_task(self): self.assertFalse(any(d.title.lower()=="login" for d in analyze("Login required. No login required.").deliverables))
    def test_tentative_payment(self): self.assertTrue(self.status("Maybe add payment","payment","unclear"))
    def test_non_payment_not_missing(self): self.assertFalse(self.status("Website without payments","payment","missing"))
    def test_acceptance_missing(self): self.assertTrue(self.status("Website","acceptance","missing"))
    def test_acceptance_known(self): self.assertFalse(self.status("Website. Acceptance criteria: must pass usability tests.","acceptance","missing"))
    def test_website_content_missing(self): self.assertTrue(self.status("Website","content","missing"))
    def test_mobile_no_hosting_question(self): self.assertFalse(self.status("Mobile app","hosting","missing"))
    def test_evidence_exact(self):
        for e in EXAMPLES:
            b=analyze(e["request"])
            for f in b.findings:
                if f.evidence:self.assertEqual(b.original_request[f.evidence.start:f.evidence.end],f.evidence.quote)
    def test_unicode_evidence(self):
        t="🌱 Create a website with booking."
        b=analyze(t)
        for f in b.findings:
            if f.evidence:self.assertEqual(t[f.evidence.start:f.evidence.end],f.evidence.quote)
    def test_missing_no_quote(self): self.assertTrue(all(f.evidence is None for f in analyze("Website").findings if f.status=="missing"))
    def test_tasks_confirmed_only(self):
        b=analyze(EXAMPLES[0]["request"]); ids={f.id for f in b.findings if f.status=="confirmed"}
        self.assertTrue(all(d.requirement_id in ids for d in b.deliverables))
    def test_question_dedup(self):
        qs=analyze("Modern professional premium website ASAP urgently").questions
        self.assertEqual(len({q.text for q in qs}),len(qs))
    def test_question_priority(self):
        qs=analyze("Website ASAP").questions;r={"critical":0,"important":1,"optional":2}
        self.assertEqual([r[q.priority] for q in qs], sorted(r[q.priority] for q in qs))
    def test_ten_examples(self): self.assertEqual(len(EXAMPLES),10)
    def test_deterministic(self):
        self.assertEqual(analyze(EXAMPLES[0]["request"]).model_dump(),analyze(EXAMPLES[0]["request"]).model_dump())
    def test_invalid_evidence_rejected(self):
        b=analyze("Create a website").model_dump(); f=next(f for f in b["findings"] if f["evidence"]); f["evidence"]["quote"]="fabricated"
        with self.assertRaises(ValueError): Brief.model_validate(b)
    def test_evidence_end_cannot_exceed_original_request(self):
        b=analyze("Create a website").model_dump()
        evidence=next(f["evidence"] for f in b["findings"] if f["evidence"])
        evidence["end"]=len(b["original_request"])+1
        with self.assertRaises(ValueError):
            Brief.model_validate(b)
    def test_question_must_reference_existing_finding(self):
        b=analyze("Create a modern website").model_dump()
        b["questions"][0]["finding_id"]="missing-finding"
        with self.assertRaises(ValueError):
            Brief.model_validate(b)
    def test_unstructured_fallback(self): self.assertTrue(self.status("Hello there","scope","missing"))
