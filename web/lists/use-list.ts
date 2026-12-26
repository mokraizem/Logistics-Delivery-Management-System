import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, meQuery, problemOf, queries } from '../api.ts';
import { useText } from '../lang.tsx';
import type { Note } from './Lists.tsx';

/** Loading, saving, moving with undo, and which panel is open: the same for companies and people. */
export function useList<T extends { id: string; name: string }>(path: string) {
  const text = useText();
  const [open, setOpen] = useState<string | null>(null); // an id, or 'new'
  const [note, setNote] = useState<Note>(null);
  const { data = [], error } = useQuery({ queryKey: [path], queryFn: () => api<T[]>(path) });

  const say = (e: unknown) => {
    const problem = problemOf(e);
    // Signed out or closed: asking again who we are brings up the sign-in page.
    if (problem === 'signed_out' || problem === 'closed') queries.invalidateQueries(meQuery);
    return text.problem[problem];
  };

  const save = useMutation({
    mutationFn: ({ id, ...body }: { id: string } & Record<string, unknown>) =>
      id === 'new' ? api(path, 'POST', body) : api(`${path}/${id}`, 'PATCH', body),
    // Show the change at once, and take it back if the server refuses it.
    onMutate: ({ id, ...body }) => {
      const before = queries.getQueryData<T[]>([path]);
      queries.setQueryData<T[]>([path], (all) =>
        all?.map((x) => (x.id === id ? { ...x, ...body } : x)),
      );
      return before;
    },
    onError: (_e, _body, before) => queries.setQueryData([path], before),
    onSettled: () => queries.invalidateQueries({ queryKey: [path] }),
  });

  function show(id: string | null) {
    save.reset();
    setOpen(id);
  }

  function submit(body: Record<string, unknown> & { name: string }) {
    if (!open) return;
    save.mutate(
      { ...body, id: open },
      {
        onSuccess: () => {
          setNote({ text: (open === 'new' ? text.lists.added : text.lists.saved)(body.name) });
          setOpen(null);
        },
      },
    );
  }

  function move(id: string, field: keyof T, to: string, names: Record<string, string>) {
    const item = data.find((x) => x.id === id);
    const from = String(item?.[field]);
    if (!item || from === to) return;
    const go = (where: string, undo?: () => void) =>
      save.mutate(
        { id, [field]: where },
        {
          onSuccess: () =>
            setNote({ text: text.lists.moved(item.name, names[where] ?? where), undo }),
          onError: (e) => setNote({ text: say(e), problem: true }),
        },
      );
    go(to, () => go(from));
  }

  return {
    data,
    open,
    show,
    submit,
    move,
    busy: save.isPending,
    problem: open && save.error ? say(save.error) : null,
    say: setNote,
    note: error ? { text: say(error), problem: true } : note,
  };
}
