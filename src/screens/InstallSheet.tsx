import { Icon } from '../components/icons';
import { Button, Card, Sheet } from '../components/ui';
import { isIOSNonSafari } from '../lib/platform';
import { useStore } from '../state/store';
import { useData } from './DataFlows';

export function InstallSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { sessions } = useStore();
  const data = useData();
  const steps = [
    isIOSNonSafari() ? 'Open this page in Safari, then tap Share (on newer iPhones it’s in the ••• menu)' : 'Tap Share (on newer iPhones it’s in the ••• menu)',
    'Choose Add to Home Screen',
    'Keep “Open as Web App” on, then tap Add',
  ];
  return (
    <Sheet open={open} onClose={onClose} title="Add Cadence to your Home Screen" hideTitle action={<Button variant="plain" className="font-semibold" onClick={onClose}>Done</Button>}>
      <div className="pb-4">
        <h2 className="text-title-2">Add Cadence to your Home Screen</h2>
        <ol className="mt-4 space-y-4">
          {steps.map((s, i) => (
            <li key={s} className="flex items-start gap-3">
              <span className="tnum grid size-7 shrink-0 place-items-center rounded-full bg-accent text-footnote font-semibold text-on-accent">{i + 1}</span>
              <span className="pt-0.5 text-body">
                {s}
                {i === 0 && <Icon name="arrow-up-on-square" size={18} className="ml-1.5 inline-block align-text-bottom text-accent" />}
              </span>
            </li>
          ))}
        </ol>
        {sessions.length > 0 && (
          <Card tint className="mt-6">
            <div className="flex items-start gap-3">
              <Icon name="information-circle" size={22} className="mt-0.5 shrink-0 text-accent" />
              <div className="min-w-0 flex-1">
                <p className="text-headline">Started in Safari already?</p>
                <p className="mt-1 text-subhead">The Home Screen app has its own storage. Export a backup now, then import it in the app.</p>
                <Button variant="tinted" className="mt-3 !h-11 bg-accent/10" onClick={() => void data.exportNow()}>Export backup</Button>
              </div>
            </div>
          </Card>
        )}
      </div>
    </Sheet>
  );
}
