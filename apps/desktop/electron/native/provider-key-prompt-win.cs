// Windows-only input surface. The inherited output pipe goes exclusively to
// Electron main; exit 0 means submitted, 1 cancelled, 2 failed.
using System;
using System.Drawing;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

internal sealed class ProviderKeyPrompt : Form
{
    private const int KeyLimit = 8192;
    private readonly TextBox key = new TextBox {
        AccessibleName = "OpenAI API key", UseSystemPasswordChar = true,
        MaxLength = KeyLimit + 1, Dock = DockStyle.Top
    };
    private readonly Label error = new Label { AutoSize = true };
    private bool submitted;

    private ProviderKeyPrompt(string profile, bool replace)
    {
        Text = "OLYQA - OpenAI API key";
        FormBorderStyle = FormBorderStyle.FixedDialog;
        StartPosition = FormStartPosition.CenterParent;
        ShowInTaskbar = false;
        MaximizeBox = false;
        MinimizeBox = false;
        AutoScaleMode = AutoScaleMode.Dpi;
        AutoSize = true;
        AutoSizeMode = AutoSizeMode.GrowAndShrink;
        Font = SystemFonts.MessageBoxFont;

        var layout = new TableLayoutPanel {
            AutoSize = true, Dock = DockStyle.Fill, Padding = new Padding(16), ColumnCount = 1,
            MinimumSize = new Size(360, 0)
        };
        layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
        layout.Controls.Add(new Label {
            AutoSize = true, MaximumSize = new Size(360, 0), UseMnemonic = false, AutoEllipsis = false,
            Text = "Profile: " + profile
        });
        layout.Controls.Add(new Label { AutoSize = true, Text = "OpenAI API &key", TabIndex = 0 });
        key.TabIndex = 1;
        layout.Controls.Add(key);
        layout.Controls.Add(error);
        var actions = new FlowLayoutPanel {
            AutoSize = true, Dock = DockStyle.Fill, FlowDirection = FlowDirection.RightToLeft, WrapContents = false
        };
        var cancel = new Button { Text = "Cancel", AutoSize = true };
        cancel.Click += delegate { Close(); };
        var save = new Button { Text = replace ? "Replace key" : "Save key", AutoSize = true };
        save.Click += SaveKey;
        key.TextChanged += delegate { error.Text = ""; };
        actions.Controls.Add(cancel);
        actions.Controls.Add(save);
        layout.Controls.Add(actions);
        Controls.Add(layout);
        AcceptButton = save;
        CancelButton = cancel;
        Shown += delegate { key.Focus(); };
        FormClosing += delegate { key.Clear(); };
    }

    private static bool IsKey(string value)
    {
        if (value.Length == 0 || value.Length > KeyLimit) return false;
        foreach (char c in value) if (c < '!' || c > '~') return false;
        return true;
    }

    private void SaveKey(object sender, EventArgs args)
    {
        string value = key.Text;
        if (!IsKey(value))
        {
            error.Text = "Enter a key without spaces or line breaks.";
            key.Focus();
            return;
        }

        byte[] bytes = System.Text.Encoding.ASCII.GetBytes(value);
        try
        {
            key.Clear();
            using (var output = Console.OpenStandardOutput()) output.Write(bytes, 0, bytes.Length);
            submitted = true;
            Close();
        }
        finally
        {
            Array.Clear(bytes, 0, bytes.Length);
        }
    }

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool IsWindow(IntPtr handle);

    private sealed class OwnerWindow : IWin32Window
    {
        public OwnerWindow(IntPtr handle) { Handle = handle; }
        public IntPtr Handle { get; private set; }
    }

    [STAThread]
    private static int Main(string[] args)
    {
        try
        {
            ulong handle;
            if (args.Length != 3 || !ulong.TryParse(args[0], NumberStyles.HexNumber, CultureInfo.InvariantCulture, out handle) ||
                args[1].Length < 1 || args[1].Length > 100 || (args[2] != "add" && args[2] != "replace") ||
                !Console.IsInputRedirected || !Console.IsOutputRedirected) return 2;
            var owner = new IntPtr(unchecked((long)handle));
            if (!IsWindow(owner)) return 2;

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.SetUnhandledExceptionMode(UnhandledExceptionMode.ThrowException);
            using (var form = new ProviderKeyPrompt(args[1], args[2] == "replace"))
            {
                // The parent holds stdin open but never sends data. This also
                // removes the prompt if Electron exits without normal teardown.
                new Thread(delegate () {
                    try { Console.OpenStandardInput().ReadByte(); }
                    finally { Environment.Exit(2); }
                }) { IsBackground = true }.Start();
                // Owned, but not modal across processes: a killed helper must
                // not leave the Electron window disabled.
                using (var context = new ApplicationContext(form))
                {
                    form.Show(new OwnerWindow(owner));
                    Application.Run(context);
                }
                return form.submitted ? 0 : 1;
            }
        }
        catch
        {
            return 2; // Never write native exception details to either stream.
        }
    }
}
