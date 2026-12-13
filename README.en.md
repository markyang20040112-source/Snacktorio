[繁體中文](README.md) · **English**

<p align="left">
  <a href="https://markyang20040112-source.github.io/Snacktorio/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="assets/banner-dark.svg" />
      <img src="assets/banner-light.svg" alt="Snacktorio Automated Factory Planner Website" width="100%" />
    </picture>
  </a>
</p>

<p align="left">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/pipeline-badges-en-dark.svg" />
    <img src="assets/pipeline-badges-en-light.svg" alt="Workflow: Pick Dishes & Target, Plan Machines Fluids & Power, Test in Live Sandbox, Check Flow & Contribute" />
  </picture>
</p>

> Pick your target dishes and output rate to calculate machines, fluids, and power—then wire and verify your factory live in the browser sandbox.

**[▶ Launch Snacktorio Factory Planner Website](https://markyang20040112-source.github.io/Snacktorio/)** (Free, browser-based, no sign-in required)

[Showcase](#showcase) · [Key Features](#features) · [Community Updates](#contribute) · [Local Setup & Guides](#more)

---

<a id="showcase"></a>
## Live Website Showcase

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/showcase/01-sandbox-closeup.png" alt="Interactive Sandbox Simulation" width="100%" />
      <br />
      <strong>Interactive Sandbox</strong>: Generate layouts in one click and inspect glowing orthogonal connections live.
    </td>
    <td width="50%" valign="top">
      <img src="assets/showcase/02-parallel-planner.png" alt="Parallel Dish Planner" width="100%" />
      <br />
      <strong>Parallel Dish Planner</strong>: Plan multiple dishes together while merging shared machines, fluids, and power.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/showcase/03-health-audit.png" alt="One-Click Line Health Check" width="100%" />
      <br />
      <strong>One-Click Line Check</strong>: Verify machine counts, fluid flow, power balance, and wiring completeness.
    </td>
    <td width="50%" valign="top">
      <img src="assets/showcase/04-workbench-community.png" alt="Data Workbench & Community Portals" width="100%" />
      <br />
      <strong>Data Workbench &amp; Community</strong>: Adjust game data live and submit updates via the three top portals.
    </td>
  </tr>
</table>

---

<a id="features"></a>
## Key Features

* **Live Interactive Sandbox**: Drag and wire machines freely with undo/redo support, or expand single and multi-dish factory blueprints in one click.
* **Single & Parallel Dish Planning**: Calculate exact machine counts, dedicated fluid lines, and balanced power setups, with live recipe-source switching and ingredient isolation alerts.
* **One-Click Flow & Wiring Check**: Automatically spot bottlenecks, fluid starvation, power deficits, or unconnected machines before building in-game.
* **Built-In Guided Tour**: First-time visitors get an interactive spotlight walkthrough, replayable anytime from the header or footer.

---

<a id="contribute"></a>
## Community Updates Without an Account

Use the three portals at the top-right of the **[live website](https://markyang20040112-source.github.io/Snacktorio/)**:

* **Issue Feedback**: Report bugs or share improvement ideas (screenshot/video links supported).
* **Data Updates**: Edit or add recipes and machines directly in the Data Workbench, verify calculations, and submit proposals in one click.
* **Collaborator Application**: Apply directly from the website to help maintain game data long-term.

---

<a id="more"></a>
<details>
<summary>Run Locally or Browse Reference Guides</summary>

```bash
git clone https://github.com/markyang20040112-source/Snacktorio.git
cd Snacktorio
npm install
npm run dev
```

Reference documentation (in Traditional Chinese) is available in [`docs/`](docs/README.md).

</details>

---

[Snacktorio on Steam](https://store.steampowered.com/app/1902940/Snacktorio/) · [MIT License](LICENSE)
