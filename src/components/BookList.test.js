/**
 * react-scripts 3.0 runs tests in jsdom 11, which has no MutationObserver
 * (needed by Testing Library's async queries), so use the bundled jsdom 14.
 * @jest-environment jsdom-fourteen
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BookList from './BookList';

// BookList imports axios (unused) and Jest here can't load its ESM build.
jest.mock('axios', () => ({}));

// The landing-page carousels fetch their own data and aren't under test here.
jest.mock('./Slider', () => () => null);
jest.mock('./ChildrensBooks', () => () => null);
jest.mock('./TrendingBooks', () => () => null);

const makeDocs = (prefix, count) =>
  Array.from({ length: count }, (_, i) => ({
    key: `/works/${prefix}${i + 1}`,
    title: `${prefix} book ${i + 1}`,
  }));

const jsonResponse = (body) => Promise.resolve({ json: () => Promise.resolve(body) });

let searchResponses;

beforeEach(() => {
  searchResponses = {};
  global.fetch = jest.fn((url) => {
    if (url.startsWith('https://openlibrary.org/search.json')) {
      const q = new URL(url).searchParams.get('q');
      return jsonResponse(
        searchResponses[q] || {
          detail: [{ msg: 'Value error, Query too short, must be at least 3 characters' }],
        }
      );
    }
    return jsonResponse({ works: [] });
  });
});

afterEach(() => {
  delete global.fetch;
});

const renderBookList = () =>
  render(
    <MemoryRouter>
      <BookList />
    </MemoryRouter>
  );

const search = (term) => {
  fireEvent.change(screen.getByPlaceholderText('Enter your search query'), {
    target: { value: term },
  });
  fireEvent.click(document.querySelector('.navbar-search .search-button'));
};

test('encodes the search term in the request URL', async () => {
  searchResponses['C# & Java'] = { docs: makeDocs('Code', 1) };
  renderBookList();

  search('C# & Java');

  expect(await screen.findByText('Code book 1')).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledWith(
    'https://openlibrary.org/search.json?q=C%23%20%26%20Java'
  );
});

test('shows the "no books" message instead of crashing on an API error response', async () => {
  renderBookList();

  search('ab');

  expect(
    await screen.findByText('No books found. Please try a different search term.')
  ).toBeInTheDocument();
});

test('a new search starts again from the first page of results', async () => {
  searchResponses['first'] = { docs: makeDocs('First', 25) };
  searchResponses['second'] = { docs: makeDocs('Second', 3) };
  renderBookList();

  search('first');
  await screen.findByText('First book 1');
  fireEvent.click(screen.getByText('3'));
  expect(screen.getByText('First book 21')).toBeInTheDocument();

  search('second');

  await waitFor(() => expect(screen.getByText('Second book 1')).toBeInTheDocument());
  expect(screen.getByText('Second book 3')).toBeInTheDocument();
});
