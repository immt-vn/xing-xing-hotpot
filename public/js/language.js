(() => {
    const key = "xingLanguage";
    const picker = document.createElement("select");
    picker.id = "xing-language";
    picker.translate = false;
    picker.setAttribute("aria-label", "Language / Ngôn ngữ");
    picker.add(new Option("EN", "en"));
    picker.add(new Option("VI", "vi"));
    picker.title = "English / Tiếng Việt";
    picker.style.cssText = "flex:none;width:auto;height:36px;background:#191a20;color:#edce96;border:1px solid #bc955c;border-radius:6px;padding:0 8px;font:600 13px system-ui;cursor:pointer";

    if (window === window.top) {
        const actions = document.querySelector(".menu-header-actions, .orders-header-actions, .staff-header .header-actions");
        const header = document.querySelector("header");
        if (actions) actions.prepend(picker);
        else if (header) header.insertBefore(picker, header.querySelector("#mobile-toggle, .payment-back"));
        else if (document.querySelector(".login-content")) {
            document.querySelector(".login-content").prepend(picker);
            picker.style.cssFloat = "right";
        } else {
            // The standalone guide has an absolutely positioned title bar.
            document.querySelector(".xx-stage")?.append(picker);
            picker.style.cssText += "position:absolute;top:48px;right:3vw;z-index:5;";
        }
    }

    const originals = new WeakMap();
    const attributes = ["placeholder", "aria-label", "title", "alt"];
    let messages = {};
    let request = 0;

    function translate(value) {
        if (document.documentElement.lang !== "vi") return value;
        const text = value.trim().replace(/\s+/g, " ");
        if (Object.hasOwn(messages, text)) return messages[text];
        return text
            .replace(/^Table (\d+)(?=$| — )/, "Bàn $1")
            .replace(/^Bàn (\d+) — Your table$/, "Bàn $1 — Bàn của bạn")
            .replace(/^Bàn (\d+) — Join table$/, "Bàn $1 — Tham gia bàn")
            .replace(/^(\d+) dishes$/, "$1 món")
            .replace(/^(\d+) submitted order\(s\)$/, "$1 đơn đã gửi")
            .replace(/^Welcome to Table (\d+)/, "Chào mừng đến bàn $1")
            .replace(/^(.+) added to your table\.$/, (_, name) => "Đã thêm " + (messages[name] ?? name) + " vào giỏ.")
            .replace(/^(\d+) items selected$/, "Đã chọn $1 món")
            .replace(/^Step (\d+) of (\d+)$/, "Bước $1/$2")
            .replace(/^Add to Your Table — /, "Thêm vào giỏ — ")
            .replace(/^Order #(\d+)$/, "Đơn #$1")
            .replace(/^Reservation request #(\d+) received\. Staff will use your phone number to follow up\.$/, "Đã nhận yêu cầu đặt bàn #$1. Nhân viên sẽ liên hệ qua điện thoại.")
            .replace(/^([\d–]+) sec per slice$/, "$1 giây mỗi lát")
            .replace(/^([\d–]+) (mins|sec)(.*)$/, (_, n, unit, extra) =>
                n + (unit === "mins" ? " phút" : " giây") +
                extra.replace("to heat through", "để nóng đều")
                    .replace("until tender", "đến khi mềm").replace("cook through", "nấu chín kỹ"))
            .replace(/^Soups: (.+)$/, (_, soups) => "Nước lẩu: " + soups.split(", ").map(s => messages[s] ?? s).join(", "));
    }
    window.xingTranslate = translate;

    // Restore original spacing and wording when switching back, even after live updates.
    function update(node, attr) {
        const current = attr ? node.getAttribute(attr) : node.data;
        if (!current?.trim()) return;
        const saved = originals.get(node) ?? {};
        const last = saved[attr];
        const source = last?.output === current ? last.source : current;
        const result = translate(source);
        const output = result === source.trim().replace(/\s+/g, " ") ? source : result;
        if (output === current) return;
        saved[attr] = { source, output };
        originals.set(node, saved);
        if (attr) node.setAttribute(attr, output);
        else node.data = output;
    }

    function visit(node) {
        if (node.nodeType === Node.TEXT_NODE) {
            update(node);
        } else if (node.nodeType === Node.ELEMENT_NODE &&
            !node.matches('script,style,[translate="no"]')) {
            for (const attr of attributes) if (node.hasAttribute(attr)) update(node, attr);
            if (!node.matches("textarea")) node.childNodes.forEach(visit);
        }
    }

    const observer = new MutationObserver(records => {
        for (const record of records) {
            const parent = record.target.parentElement;
            if (parent?.closest('script,style,textarea,[translate="no"]') ||
                record.target.matches?.('[translate="no"]')) continue;
            if (record.type === "childList") record.addedNodes.forEach(visit);
            else if (record.type === "attributes") update(record.target, record.attributeName);
            else update(record.target);
        }
    });

    async function select(language) {
        const id = ++request;
        try {
            const response = await fetch("/api/translations/" + language);
            if (!response.ok) throw Error("Translations unavailable");
            const data = await response.json();
            if (id !== request) return;
            messages = data;
        } catch {
            if (id !== request) return;
            if (language === "vi") {
                picker.value = document.documentElement.lang;
                picker.setCustomValidity("Không thể tải tiếng Việt. Please try again.");
                picker.reportValidity();
                return;
            }
        }
        picker.setCustomValidity("");
        picker.value = language;
        observer.disconnect();
        document.documentElement.lang = language;
        visit(document.documentElement);
        if (language === "vi") observer.observe(document.documentElement, {
            subtree: true, childList: true, characterData: true, attributeFilter: attributes
        });
        try { localStorage.setItem(key, language); } catch {}
        document.getElementById("search-input")?.dispatchEvent(new Event("input"));
    }

    picker.onchange = () => select(picker.value);
    window.addEventListener("storage", event => {
        if (event.key === key) select(event.newValue === "vi" ? "vi" : "en");
    });
    try { if (localStorage.getItem(key) === "vi") select("vi"); } catch {}
})();
