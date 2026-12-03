/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

import {Column, CompactColumn, scout} from '../../src';
import {TableSpecHelper} from '../../src/testing/index';

describe('TableCompactHandler', () => {
  let session: SandboxSession, helper: TableSpecHelper;

  beforeEach(() => {
    setFixtures(sandbox());
    session = sandboxSession();
    helper = new TableSpecHelper(session);
  });

  describe('handle', () => {
    describe('compact is true', () => {
      it('adds compact column and makes others invisible', () => {
        let table = helper.createTable(helper.createModelFixture(2, 1));
        expect(table.columns[0].visible).toBe(true);
        expect(table.columns[1].visible).toBe(true);
        expect(table.compactColumn).toBe(null);

        table.setCompact(true);
        expect(table.columns[0].visible).toBe(false);
        expect(table.columns[1].visible).toBe(false);
        expect(table.compactColumn instanceof CompactColumn).toBe(true);
      });

      it('ignores checkable and rowIcon columns', () => {
        let table = helper.createTable(helper.createModelFixture(2, 1));
        table.setCheckable(true);
        table.setRowIconVisible(true);
        expect(table.checkableColumn.visible).toBe(true);
        expect(table.rowIconColumn.visible).toBe(true);
        expect(table.columns[2].visible).toBe(true);
        expect(table.columns[3].visible).toBe(true);
        expect(table.compactColumn).toBe(null);

        table.setCompact(true);
        expect(table.checkableColumn.visible).toBe(true);
        expect(table.rowIconColumn.visible).toBe(true);
        expect(table.columns[2].visible).toBe(false);
        expect(table.columns[3].visible).toBe(false);
        expect(table.compactColumn instanceof CompactColumn).toBe(true);
      });

      it('reacts to column structure changes', () => {
        let table = helper.createTable(helper.createModelFixture(1, 1));
        expect(table.columns[0].visible).toBe(true);
        expect(table.compactColumn).toBe(null);

        table.setCompact(true);
        expect(table.columns[0].visible).toBe(false);
        expect(table.compactColumn instanceof CompactColumn).toBe(true);

        const newColumn = scout.create(Column, {parent: table, text: 'new column'});
        table.insertColumn(newColumn);
        expect(newColumn.visible).toBe(false);
      });

      it('keeps a column invisible that becomes displayable later', () => {
        let table = helper.createTable(helper.createModelFixture(2, 1));
        let column = table.columns[1];
        column.setDisplayable(false);
        expect(column.visible).toBe(false);

        table.setCompact(true);
        expect(column.visible).toBe(false);
        expect(table.rows[0].compactValue.indexOf(table.rows[0].cells[1].text) >= 0).toBe(false);

        column.setDisplayable(true);
        expect(column.displayable).toBe(true);
        expect(column.compacted).toBe(true);
        expect(column.visible).toBe(false);
        expect(table.rows[0].compactValue.indexOf(table.rows[0].cells[1].text) >= 0).toBe(true);

        table.setCompact(false);
        expect(column.visible).toBe(true);
      });
    });

    describe('compact is false', () => {
      it('removes compact column and makes others visible', () => {
        let table = helper.createTable(helper.createModelFixture(2, 1));
        table.setCompact(true);
        expect(table.columns[0].visible).toBe(false);
        expect(table.columns[1].visible).toBe(false);
        expect(table.compactColumn instanceof CompactColumn).toBe(true);

        table.setCompact(false);
        expect(table.columns[0].visible).toBe(true);
        expect(table.columns[1].visible).toBe(true);
        expect(table.compactColumn).toBe(null);
      });
    });
  });

  describe('updateValue', () => {
    it('computes compactValue for each row', () => {
      let table = helper.createTable(helper.createModelFixture(2, 2));
      let row0 = table.rows[0];
      let row1 = table.rows[1];
      expect(row0.compactValue).toBe(null);
      expect(row1.compactValue).toBe(null);

      table.setCompact(true);
      expect(row0.compactValue.indexOf(row0.cells[0].text) >= 0).toBe(true);
      expect(row0.compactValue.indexOf(row0.cells[1].text) >= 0).toBe(true);
      expect(row1.compactValue.indexOf(row1.cells[0].text) >= 0).toBe(true);
      expect(row1.compactValue.indexOf(row1.cells[1].text) >= 0).toBe(true);
    });

    it('renders compactValue', () => {
      let table = helper.createTable(helper.createModelFixture(2, 2));
      table.render();
      let row0 = table.rows[0];
      let row1 = table.rows[1];
      expect(row0.compactValue).toBe(null);
      expect(row1.compactValue).toBe(null);

      table.setCompact(true);
      expect(row0.compactValue.indexOf(row0.cells[0].text) >= 0).toBe(true);
      expect(row0.compactValue.indexOf(row0.cells[1].text) >= 0).toBe(true);
      expect(table.$cell(table.compactColumn, row0.$row)[0].innerHTML.indexOf(row0.cells[0].text) >= 0).toBe(true);
      expect(table.$cell(table.compactColumn, row0.$row)[0].innerHTML.indexOf(row0.cells[1].text) >= 0).toBe(true);
      expect(row1.compactValue.indexOf(row1.cells[0].text) >= 0).toBe(true);
      expect(row1.compactValue.indexOf(row1.cells[1].text) >= 0).toBe(true);
      expect(table.$cell(table.compactColumn, row1.$row)[0].innerHTML.indexOf(row1.cells[0].text) >= 0).toBe(true);
      expect(table.$cell(table.compactColumn, row1.$row)[0].innerHTML.indexOf(row1.cells[1].text) >= 0).toBe(true);
    });

    it('updates compactValue if a row is updated', () => {
      let table = helper.createTable(helper.createModelFixture(2, 2));
      table.render();
      table.setCompact(true);
      let row0 = table.rows[0];
      expect(row0.compactValue.indexOf(row0.cells[0].text) >= 0).toBe(true);
      expect(row0.compactValue.indexOf(row0.cells[1].text) >= 0).toBe(true);

      let row = {
        id: row0.id,
        cells: ['newCellText0', 'newCellText1']
      };
      table.updateRows([row]);
      row0 = table.rows[0];
      expect(row0.compactValue.indexOf('newCellText0') >= 0).toBe(true);
      expect(row0.compactValue.indexOf('newCellText1') >= 0).toBe(true);
      expect(table.$cell(table.compactColumn, row0.$row)[0].innerHTML.indexOf('newCellText1') >= 0).toBe(true);
      expect(table.$cell(table.compactColumn, row0.$row)[0].innerHTML.indexOf('newCellText1') >= 0).toBe(true);
    });

    it('computes compactValue if a row is inserted', () => {
      let table = helper.createTable(helper.createModelFixture(2, 2));
      table.render();
      table.setCompact(true);

      table.insertRow({cells: ['newCellText0', 'newCellText1']});
      expect(table.rows[2].compactValue.indexOf('newCellText0') >= 0).toBe(true);
      expect(table.rows[2].compactValue.indexOf('newCellText1') >= 0).toBe(true);
      expect(table.$cell(table.compactColumn, table.rows[2].$row)[0].innerHTML.indexOf('newCellText1') >= 0).toBe(true);
      expect(table.$cell(table.compactColumn, table.rows[2].$row)[0].innerHTML.indexOf('newCellText1') >= 0).toBe(true);
    });

    it('updates compactValue if a column toggles its visibility', () => {
      let table = helper.createTable(helper.createModelFixture(2, 2));
      table.render();
      table.setCompact(true);
      let row0 = table.rows[0];
      expect(row0.compactValue.indexOf(row0.cells[0].text) >= 0).toBe(true);
      expect(row0.compactValue.indexOf(row0.cells[1].text) >= 0).toBe(true);

      table.columns[0].setVisible(false);
      expect(row0.compactValue.indexOf(row0.cells[0].text) >= 0).toBe(false);
      expect(row0.compactValue.indexOf(row0.cells[1].text) >= 0).toBe(true);
      expect(table.$cell(table.compactColumn, row0.$row)[0].innerHTML.indexOf(row0.cells[0].text) >= 0).toBe(false);
      expect(table.$cell(table.compactColumn, row0.$row)[0].innerHTML.indexOf(row0.cells[1].text) >= 0).toBe(true);

      table.columns[0].setVisible(true);
      expect(row0.compactValue.indexOf(row0.cells[0].text) >= 0).toBe(true);
      expect(row0.compactValue.indexOf(row0.cells[1].text) >= 0).toBe(true);
      expect(table.$cell(table.compactColumn, row0.$row)[0].innerHTML.indexOf(row0.cells[0].text) >= 0).toBe(true);
      expect(table.$cell(table.compactColumn, row0.$row)[0].innerHTML.indexOf(row0.cells[1].text) >= 0).toBe(true);
    });
  });

  describe('useOnlyVisibleColumns', () => {
    it('if true invisible columns are ignored', () => {
      let table = helper.createTable(helper.createModelFixture(2, 2));
      table.columns[0].setVisible(false);
      let row0 = table.rows[0];
      let row1 = table.rows[1];
      expect(row0.compactValue).toBe(null);
      expect(row1.compactValue).toBe(null);

      table.setCompact(true);
      expect(row0.compactValue.indexOf(row0.cells[0].text) >= 0).toBe(false);
      expect(row0.compactValue.indexOf(row0.cells[1].text) >= 0).toBe(true);
      expect(row1.compactValue.indexOf(row1.cells[0].text) >= 0).toBe(false);
      expect(row1.compactValue.indexOf(row1.cells[1].text) >= 0).toBe(true);
    });

    it('if false invisible columns are not ignored', () => {
      let table = helper.createTable(helper.createModelFixture(2, 2));
      table.columns[0].setVisible(false);
      table.compactHandler.setUseOnlyVisibleColumns(false);
      let row0 = table.rows[0];
      let row1 = table.rows[1];
      expect(row0.compactValue).toBe(null);
      expect(row1.compactValue).toBe(null);

      table.setCompact(true);
      expect(row0.compactValue.indexOf(row0.cells[0].text) >= 0).toBe(true);
      expect(row0.compactValue.indexOf(row0.cells[1].text) >= 0).toBe(true);
      expect(row1.compactValue.indexOf(row1.cells[0].text) >= 0).toBe(true);
      expect(row1.compactValue.indexOf(row1.cells[1].text) >= 0).toBe(true);
    });
  });

  describe('columnFilters', () => {
    it('can return false to not accept a column', () => {
      let table = helper.createTable(helper.createModelFixture(2, 2));
      const filter = column => column !== table.columns[0];
      table.compactHandler.addColumnFilter(filter);
      let row0 = table.rows[0];
      let row1 = table.rows[1];
      expect(row0.compactValue).toBe(null);
      expect(row1.compactValue).toBe(null);

      table.setCompact(true);
      expect(row0.compactValue.includes(row0.cells[0].text)).toBe(false);
      expect(row0.compactValue.includes(row0.cells[1].text)).toBe(true);
      expect(row1.compactValue.includes(row1.cells[0].text)).toBe(false);
      expect(row1.compactValue.includes(row1.cells[1].text)).toBe(true);

      table.compactHandler.removeColumnFilter(filter);
      table.setCompact(false);
      table.setCompact(true);
      expect(row0.compactValue.includes(row0.cells[0].text)).toBe(true);
      expect(row0.compactValue.includes(row0.cells[1].text)).toBe(true);
      expect(row1.compactValue.includes(row1.cells[0].text)).toBe(true);
      expect(row1.compactValue.includes(row1.cells[1].text)).toBe(true);
    });
  });
});
