import { FamilyTreeData, Person } from './types';

function p(partial: Person): [string, Person] {
  return [partial.id, partial];
}

export function getSampleTree(): FamilyTreeData {
  const people: Record<string, Person> = Object.fromEntries([
    p({
      id: 'gp1', name: 'Ibrahim Khan', gender: 'male', birthDate: '1945-03-12',
      deathDate: '2018-07-01',
      parents: [], spouses: ['gp2'], children: ['p1', 'p2'], siblings: [],
      notes: 'Founded the family textile business in 1970.',
    }),
    p({
      id: 'gp2', name: 'Zainab Khan', gender: 'female', birthDate: '1948-11-02',
      parents: [], spouses: ['gp1'], children: ['p1', 'p2'], siblings: [],
    }),
    p({
      id: 'p1', name: 'Ahmed Khan', gender: 'male', birthDate: '1970-05-20',
      parents: ['gp1', 'gp2'], spouses: ['p1s'], children: ['c1', 'c2'], siblings: ['p2'],
    }),
    p({
      id: 'p1s', name: 'Ayesha Khan', gender: 'female', birthDate: '1972-09-15',
      parents: [], spouses: ['p1'], children: ['c1', 'c2'], siblings: [],
    }),
    p({
      id: 'p2', name: 'Sara Malik', gender: 'female', birthDate: '1973-01-30',
      parents: ['gp1', 'gp2'], spouses: [], children: ['c3'], siblings: ['p1'],
    }),
    p({
      id: 'c1', name: 'Bilal Khan', gender: 'male', birthDate: '1998-04-10',
      parents: ['p1', 'p1s'], spouses: [], children: [], siblings: ['c2'],
    }),
    p({
      id: 'c2', name: 'Hina Khan', gender: 'female', birthDate: '2001-08-22',
      parents: ['p1', 'p1s'], spouses: [], children: [], siblings: ['c1'],
    }),
    p({
      id: 'c3', name: 'Usman Malik', gender: 'male', birthDate: '1999-12-05',
      parents: ['p2'], spouses: [], children: [], siblings: [],
    }),
  ]);

  return { people, updatedAt: new Date().toISOString() };
}
