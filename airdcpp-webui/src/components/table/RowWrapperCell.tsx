import * as React from 'react';
import { CellProps } from 'fixed-data-table-2';

import * as UI from '@/types/ui';
import classNames from 'classnames';

import { useSessionStoreProperty } from '@/context/SessionStoreContext';
import {
  findRowHighlightRule,
  getHighlightRuleClassName,
  getHighlightRuleStyle,
} from '@/utils/HighlightRuleUtils';

import '@/components/text/highlight-rules.css';

export interface RowWrapperCellChildProps<
  CellDataT,
  RowDataT extends UI.ActionMenuItemDataValueType,
> extends CellProps {
  cellData?: CellDataT;
  rowDataGetter?: () => RowDataT;
  rowData?: RowDataT;
  t?: UI.TranslateF;
}

export interface RowWrapperCellProps extends CellProps {
  dataLoader: any;

  renderCondition?: (columnData: any, rowData: any) => boolean;
  rowClassNameGetter?: (rowData: any) => string;
  rowHighlightSource?: UI.RowHighlightSource;
  columnKey?: string; // REQUIRED, CLONED

  children: React.ReactElement<any>;
  t: UI.TranslateF;
}

interface HighlightedCellProps {
  className: string;
  rowData: any;
  source: UI.RowHighlightSource;
  children: React.ReactNode;
}

// Reads the rules directly from the store as the table cells aren't
// updated before there is new data for them
const HighlightedCell: React.FC<HighlightedCellProps> = ({
  className,
  rowData,
  source,
  children,
}) => {
  const rules = useSessionStoreProperty(
    ({ highlightRules }) => highlightRules.compiledRules[source.context],
  );
  const rule = React.useMemo(
    () => findRowHighlightRule(rowData, source, rules),
    [rowData, source, rules],
  );

  return (
    <div
      className={classNames(className, rule && getHighlightRuleClassName(rule))}
      style={rule && getHighlightRuleStyle(rule)}
    >
      {children}
    </div>
  );
};

interface State {
  rowData: any;
}

// Generic wrapper for all cells that will handle data loading
class RowWrapperCell extends React.Component<RowWrapperCellProps> {
  state: State = {
    rowData: null,
  };

  componentDidMount() {
    this.loadData(this.props.rowIndex!);
  }

  UNSAFE_componentWillReceiveProps(nextProps: RowWrapperCellProps) {
    if (nextProps.rowIndex !== this.props.rowIndex) {
      // Remove pending update callbacks to avoid rendering each of them when the data is received
      // (there can be lots of pending requests when scrolling for long distances)
      this.props.dataLoader.removePendingRequests(this.props.rowIndex, this.onDataLoaded);
    }

    // Check if there is new data available (rowIndex may have changed as well)
    if (!this.loadData(nextProps.rowIndex!)) {
      // Avoid displaying old data
      this.setState({ rowData: null });
    }
  }

  componentWillUnmount() {
    this.props.dataLoader.removePendingRequests(this.props.rowIndex, this.onDataLoaded);
  }

  loadData = (rowIndex: number) => {
    return this.props.dataLoader.updateRowData(rowIndex, this.onDataLoaded);
  };

  shouldComponentUpdate(nextProps: RowWrapperCellProps, nextState: State) {
    return (
      nextState.rowData !== this.state.rowData || nextProps.width !== this.props.width
    );
  }

  rowDataGetter = () => {
    return this.state.rowData;
  };

  onDataLoaded = (data: any) => {
    this.setState({ rowData: data });
  };

  render() {
    const {
      columnKey,
      children,
      renderCondition,
      rowClassNameGetter,
      rowHighlightSource,
      ...other
    } = this.props;
    const { rowData } = this.state;

    if (!rowData) {
      return null;
    }

    if (renderCondition && !renderCondition(rowData[columnKey!], rowData)) {
      return null;
    }

    const className = classNames(
      'cell-wrapper',
      columnKey,
      rowClassNameGetter ? rowClassNameGetter(rowData) : undefined,
    );

    const cell = React.cloneElement(children, {
      cellData: rowData[columnKey!],

      // Don't pass the actual row data to allow cells to skip
      // re-rendering using shallow equality checks when the row data is
      // updated without leaving them with an outdated item data
      rowDataGetter: this.rowDataGetter,
      ...other,
    });

    if (rowHighlightSource) {
      return (
        <HighlightedCell
          className={className}
          rowData={rowData}
          source={rowHighlightSource}
        >
          {cell}
        </HighlightedCell>
      );
    }

    return <div className={className}>{cell}</div>;
  }
}

export default RowWrapperCell;
