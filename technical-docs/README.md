# Technical Documentation — Job Application Tracker Portal

This folder is the single source of truth for all technical documentation of the project. Every architectural decision, data flow, module breakdown, dataset/schema definition, model learning process, validation check, and execution update is maintained exclusively inside this directory as implementation progresses.

---

## Folder Index

| File | Purpose | Status |
| :--- | :--- | :--- |
| [01-architecture.md](./01-architecture.md) | System architecture, tech stack, component interactions, and architectural decisions (ADRs). | Initialized |
| [02-data-flow.md](./02-data-flow.md) | End-to-end data flow across UI, API, services, database, and ML pipelines. | Initialized |
| [03-modules.md](./03-modules.md) | Detailed breakdown of project modules, responsibilities, internal logic, and interfaces. | Initialized |
| [04-dataset-and-schema.md](./04-dataset-and-schema.md) | Datasets used, preprocessing pipelines, database schemas, and data models. | Initialized |
| [05-model-and-learning.md](./05-model-and-learning.md) | ML/AI model architecture, training loop, hyperparameters, evaluation metrics, and inference. | Initialized |
| [06-validation-and-testing.md](./06-validation-and-testing.md) | Verification steps, test suites, acceptance criteria, and validation checklists. | Initialized |
| [07-execution-log.md](./07-execution-log.md) | Chronological log of every implemented step, changes made, and validation outcomes. | Initialized |

---

## Maintenance Rules

1. **Single Location**: All technical documentation lives strictly inside `technical-docs/`.
2. **Incremental Updates**: Every time a feature, module, dataset, or model change is implemented, the relevant document(s) and `07-execution-log.md` are updated in the same iteration.
3. **Validation-First**: Every implementation step includes concrete validation checks (commands, test cases, expected outputs) recorded in `06-validation-and-testing.md` and summarized in each response.
4. **No Assumptions**: Unimplemented sections remain explicitly marked as *Pending Implementation* until built and verified.
