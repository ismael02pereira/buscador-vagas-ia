const STATUS = {
  NEW: "Nova",
  INTERESTING: "Interessante",
  APPLIED: "Candidatura feita",
  DISCARDED: "Descartada",
};
const $ = (id) => document.getElementById(id);
let page = 1;
let selectedId = null;

async function api(path, options = {}) {
  const token = sessionStorage.getItem("token") ?? prompt("Informe o API_TOKEN configurado no .env:");
  if (!token) throw new Error("Informe o token para continuar.");

  const response = await fetch(`/api/jobs${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  });
  const body = await response.json();
  if (response.status === 401) sessionStorage.removeItem("token");
  else sessionStorage.setItem("token", token);
  if (!response.ok) throw new Error(body.error);
  return body;
}

// Todo texto entra por textContent: título e descrição vêm de terceiros.
function element(tag, { text, ...props } = {}, children = []) {
  const node = Object.assign(document.createElement(tag), props);
  if (text !== undefined) node.textContent = text;
  node.append(...children);
  return node;
}

async function run(button, busyText, action) {
  if (button) button.disabled = true;
  $("message").textContent = busyText;
  try {
    $("message").textContent = (await action()) ?? "";
  } catch (error) {
    $("message").textContent = error.message;
  } finally {
    if (button) button.disabled = false;
  }
}

async function loadJobs() {
  const filters = [...new FormData($("filters"))].filter(([, value]) => value !== "");
  const { jobs, total, pageSize } = await api(`?${new URLSearchParams([...filters, ["page", page]])}`);

  $("jobs").replaceChildren(
    ...jobs.map((job) => {
      const button = element("button", { type: "button" }, [
        element("strong", { text: job.score }),
        element("span", { text: job.title }),
        element("small", { text: [job.company, job.location, STATUS[job.status]].filter(Boolean).join(" | ") }),
      ]);
      button.dataset.id = job.id;
      button.setAttribute("aria-current", String(job.id === selectedId));
      button.onclick = () => run(button, "Abrindo...", () => showJob(job.id));
      return element("li", {}, [button]);
    }),
  );
  $("previous").disabled = page === 1;
  $("next").disabled = page * pageSize >= total;
  return total ? `${total} vaga(s)` : "Nenhuma vaga encontrada.";
}

async function showJob(id) {
  render(await api(`/${id}`));
  // No celular os detalhes ficam abaixo da lista, fora da tela.
  if (matchMedia("(max-width: 799px)").matches) $("details").scrollIntoView();
}

function list(title, items) {
  if (!items.length) return [];
  return [element("h3", { text: title }), element("ul", {}, items.map((text) => element("li", { text })))];
}

function render(job) {
  selectedId = job.id;
  for (const button of $("jobs").querySelectorAll("button")) {
    button.setAttribute("aria-current", String(button.dataset.id === job.id));
  }

  const action = (text, busyText, path, options) => {
    const button = element("button", { type: "button", text });
    button.onclick = () =>
      run(button, busyText, async () => {
        render(await api(`/${job.id}${path}`, options));
        return loadJobs();
      });
    return button;
  };

  const status = element(
    "select",
    { ariaLabel: "Status da vaga" },
    Object.entries(STATUS).map(([value, text]) => element("option", { value, text })),
  );
  status.value = job.status;
  status.onchange = () =>
    run(status, "Salvando...", async () => {
      render(await api(`/${job.id}`, { method: "PATCH", body: JSON.stringify({ status: status.value }) }));
      return loadJobs();
    });

  const links = /^https?:\/\//.test(job.url)
    ? [element("a", { href: job.url, text: `Ver a vaga em ${job.source}`, target: "_blank", rel: "noopener noreferrer" })]
    : [];

  $("details").hidden = false;
  $("details").replaceChildren(
    element("h2", { text: job.title }),
    element("small", { text: `Palavras-chave: ${job.keywords.join(", ") || "nenhuma"}` }),
    element("div", { className: "actions" }, [
      status,
      action("Analisar com IA", "Analisando...", "/analysis", { method: "POST" }),
      action("Gerar rascunho", "Escrevendo...", "/draft", { method: "POST" }),
    ]),
    ...links,
    ...(job.analysis
      ? [
          element("h3", { text: `Análise da IA: ${job.analysis.score}/100` }),
          element("p", { text: job.analysis.summary }),
          ...list("Pontos fortes", job.analysis.strengths),
          ...list("Lacunas", job.analysis.gaps),
        ]
      : []),
    ...(job.draftBody
      ? [
          element("h3", { text: "Rascunho para revisar" }),
          element("p", { className: "draft", text: `${job.draftSubject}\n\n${job.draftBody}` }),
        ]
      : []),
    element("h3", { text: "Descrição" }),
    element("p", { className: "description", text: job.description || "Sem descrição." }),
  );
}

$("filters").onsubmit = (event) => {
  event.preventDefault();
  page = 1;
  run(event.submitter, "Carregando...", loadJobs);
};
$("previous").onclick = () => run(null, "Carregando...", () => (page--, loadJobs()));
$("next").onclick = () => run(null, "Carregando...", () => (page++, loadJobs()));
$("collect").onclick = (event) =>
  run(event.currentTarget, "Buscando vagas...", async () => {
    const { created, failures } = await api("/collect", { method: "POST" });
    await loadJobs();
    const failed = failures.length ? ` Fontes com falha: ${failures.map((f) => f.source).join(", ")}.` : "";
    return `${created} vaga(s) nova(s).${failed}`;
  });

run(null, "Carregando...", loadJobs);
