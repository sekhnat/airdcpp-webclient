import tcomb from '@/utils/tcomb-form';

interface ListRow {
  key: string;
  input: React.ReactNode;
  buttons: {
    type: string;
    label: React.ReactNode;
    click: React.MouseEventHandler;
  }[];
}

// The default template has room for only a few fields
const RssFilterList = {
  renderRow: ({ key, input, buttons }: ListRow) => (
    <div key={key} className="rss-filter">
      {input}
      <div className="filter-buttons">
        <div className="ui basic small buttons">
          {buttons.map(({ type, label, click }) => (
            <button key={type} className={`ui button button-${type}`} onClick={click}>
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  ),
};

export default tcomb.form.Form.templates.list.clone(RssFilterList);
