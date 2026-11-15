# ARGOS Knowledge: local document search for Claude

Ask Claude about your own files and get answers that say which file, and which
page, each fact came from. ARGOS indexes a folder on your computer: PDFs, Word,
PowerPoint and Excel files, EPUB books, notes, and mail or mbox exports. **Your
files stay on your machine.** Nothing is uploaded; the index is local too.

This plugin is for documents. For code search use the `argos` plugin from the
same marketplace. Both use the same `argos mcp` server and can be installed
together. It is the argos-native equivalent of upstream `xerj-knowledge`.

## Install

1. Install the `argos` program (one time): https://github.com/toxicwind/argos
2. Start it, and leave it running:

   ```bash
   argos --insecure --data-dir ~/argos-data
   ```

3. Add the plugin:

   ```bash
   claude plugin marketplace add toxicwind/argos
   claude plugin install argos-knowledge@argos
   ```

## Use

- `/argos-knowledge:index ~/Documents/Contracts contracts` indexes a folder under
  the name `contracts`. Run it again any time to pick up changed files.
- `/argos-knowledge:find when does the office lease renew?` searches and answers
  with citations.
- Or just ask in plain words ("find the invoice from Acme in my mail export");
  the included skill tells Claude when to search your documents.

## What is stored, and how to remove it

The index lives in the data folder you started ARGOS with (`~/argos-data`
above). To remove one folder's index: `argos autoindex remove --prefix <name>`
shows what would be deleted, and adding `--yes` deletes it.