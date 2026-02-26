/* Minimal API client (optional). If no token, the app stays local-only. */
window.PacioliAPI = (() => {
  const BASE = localStorage.getItem("PACIOLI_API_BASE") || "http://localhost:3001";
  const TOKEN_KEY = "PACIOLI_TOKEN";
  const token = () => localStorage.getItem(TOKEN_KEY);

  async function req(path, opts = {}) {
    const headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
    const t = token();
    if (t) headers.Authorization = "Bearer " + t;
    const res = await fetch(BASE + path, { ...opts, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "request_failed");
    return data;
  }

  return {
    base: BASE,
    setBase(url){ localStorage.setItem("PACIOLI_API_BASE", url); },
    setToken(t){ localStorage.setItem(TOKEN_KEY, t); },
    clearToken(){ localStorage.removeItem(TOKEN_KEY); },
    token,
    health(){ return req("/api/health"); },
    register(email,password,role){ return req("/api/auth/register",{method:"POST",body:JSON.stringify({email,password,role})}); },
    login(email,password){ return req("/api/auth/login",{method:"POST",body:JSON.stringify({email,password})}); },
    me(){ return req("/api/me"); },
    submitTest(payload){ return req("/api/tests/submit",{method:"POST",body:JSON.stringify(payload)}); },
    testHistory(){ return req("/api/tests/history"); },
    studyEvent(payload){ return req("/api/study/event",{method:"POST",body:JSON.stringify(payload)}); },
    studyStats(){ return req("/api/study/stats"); },
    nextCard(chapter,topic){ return req(`/api/study/next?chapter=${chapter||""}&topic=${encodeURIComponent(topic||"")}`); },
    reviewCard(payload){ return req("/api/study/review",{method:"POST",body:JSON.stringify(payload)}); },
    explain(payload){ return req("/api/explain",{method:"POST",body:JSON.stringify(payload)}); },
    joinClass(join_code){ return req("/api/classes/join",{method:"POST",body:JSON.stringify({join_code})}); },
    teacherCreateClass(name){ return req("/api/teacher/classes",{method:"POST",body:JSON.stringify({name})}); },
    teacherClasses(){ return req("/api/teacher/classes"); }
  };
})();
