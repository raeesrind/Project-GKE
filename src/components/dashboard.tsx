
"use client";

import * as React from "react";
import type { Transaction } from "@/lib/types";
import { formatDistanceToNow, parseISO } from 'date-fns';
import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarInset,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { AppLogo } from "@/components/icons";
import { TransactionDetail } from "@/components/transaction-detail";
import { DollarSign, Search, Sparkles } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { Button } from "./ui/button";
import { scoreTransactionFraud } from "@/ai/flows/score-transaction-fraud";

interface DashboardProps {
  transactions: Transaction[];
}

export function Dashboard({ transactions: initialTransactions }: DashboardProps) {
  const [transactions, setTransactions] = React.useState(initialTransactions);
  const [selectedTransactionId, setSelectedTransactionId] = React.useState<string | null>(initialTransactions[0]?.id ?? null);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [isClient, setIsClient] = React.useState(false);
  const [analyzingId, setAnalyzingId] = React.useState<string | null>(null);
  const { toast } = useToast();

  const updateTransaction = React.useCallback((updatedTransaction: Partial<Transaction> & { id: string }) => {
    setTransactions(prev => 
      prev.map(t => t.id === updatedTransaction.id ? { ...t, ...updatedTransaction } : t)
    );
  }, []);

  const handleAnalyzeTransaction = React.useCallback(async (transaction: Transaction) => {
    if (analyzingId) return; // Prevent multiple analyses at once
    setAnalyzingId(transaction.id);
    try {
      const transactionInput = { ...transaction };
      // Clean up the object before sending to the AI
      delete transactionInput.isScored;
      delete transactionInput.fraudScore;
      delete transactionInput.explanation;

      const scoreResult = await scoreTransactionFraud({
        transactionData: JSON.stringify(transactionInput, null, 2),
      });
      
      updateTransaction({
        id: transaction.id,
        fraudScore: scoreResult.risk_score,
        explanation: scoreResult.explanation,
        isScored: true,
      });

    } catch (error) {
      console.error(`Error analyzing transaction ${transaction.id}:`, error);
      toast({
        title: "Analysis Error",
        description: `Could not analyze transaction ${transaction.id}. Check the console for details.`,
        variant: "destructive",
      });
      // Reset score state on error
      updateTransaction({ id: transaction.id, isScored: false, fraudScore: undefined, explanation: undefined });
    } finally {
      setAnalyzingId(null);
    }
  }, [updateTransaction, toast, analyzingId]);

  // Effect to run analysis on unscored transactions on initial load
  React.useEffect(() => {
    const unscoredTransactions = transactions.filter(t => !t.isScored && !t.isFraud);
    
    // Auto-analyze up to 5 transactions to showcase the feature without hitting rate limits
    const transactionsToAnalyze = unscoredTransactions.slice(0, 5);

    const analyzeSequentially = async () => {
      for (const t of transactionsToAnalyze) {
        await handleAnalyzeTransaction(t);
        // Add a delay to avoid hitting rate limits
        await new Promise(resolve => setTimeout(resolve, 2000)); 
      }
    };

    if (transactionsToAnalyze.length > 0) {
      analyzeSequentially();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Run only once on mount
  
  React.useEffect(() => {
    setIsClient(true);
  }, []);

  const selectedTransaction = React.useMemo(() => 
    transactions.find(t => t.id === selectedTransactionId),
    [transactions, selectedTransactionId]
  );
  
  const filteredTransactions = React.useMemo(() => {
    if (!searchQuery) return transactions;
    return transactions.filter(t => 
      t.recipient.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.sender.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.amount.toString().includes(searchQuery) ||
      t.id.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [transactions, searchQuery]);

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader>
          <div className="flex items-center gap-2">
            <AppLogo className="size-8 text-primary" />
            <h1 className="text-xl font-semibold">FraudGuard</h1>
          </div>
          <div className="relative mt-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input 
              placeholder="Search transactions..." 
              className="pl-9"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </SidebarHeader>
        <Separator />
        <SidebarContent className="p-0">
          <ScrollArea className="h-full">
            <div className="p-2 flex flex-col gap-1">
            {filteredTransactions.map((transaction) => {
              const score = transaction.fraudScore ?? 0;
              let badgeVariant: "default" | "secondary" | "destructive" | "outline" = "secondary";
              
              if (transaction.isFraud) {
                badgeVariant = "destructive";
              } else if (transaction.isScored) {
                 if (score > 0.75) badgeVariant = "destructive";
                 else if (score > 0.4) badgeVariant = "default";
              }
              
              return (
              <div
                key={transaction.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedTransactionId(transaction.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setSelectedTransactionId(transaction.id)}}
                className={cn(
                  "w-full text-left p-2 rounded-lg transition-colors cursor-pointer",
                  selectedTransactionId === transaction.id
                    ? "bg-primary/10"
                    : "hover:bg-muted"
                )}
              >
                <div className="flex justify-between items-start">
                  <div className="flex items-center gap-3">
                     <div className="p-2 bg-muted rounded-full">
                        <DollarSign className="h-5 w-5 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="font-semibold text-sm">
                        {transaction.recipient.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {isClient ? formatDistanceToNow(parseISO(transaction.timestamp), { addSuffix: true }) : '...'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-sm">
                      ${transaction.amount.toFixed(2)}
                    </p>
                    {transaction.isScored ? (
                      <Badge variant={badgeVariant} className="mt-1 text-xs">
                        {transaction.isFraud ? "Known Fraud" : `Score: ${Math.round(score * 100)}`}
                      </Badge>
                    ) : (
                      transaction.isFraud ? (
                        <Badge variant="destructive" className="mt-1 text-xs">Known Fraud</Badge>
                      ) : (
                        <Button 
                          size="sm"
                          variant="outline"
                          className="mt-1 text-xs h-auto px-2 py-1"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAnalyzeTransaction(transaction);
                          }}
                          disabled={analyzingId === transaction.id}
                        >
                          <Sparkles className="mr-1 h-3 w-3" />
                          {analyzingId === transaction.id ? 'Analyzing...' : 'Analyze'}
                        </Button>
                      )
                    )}
                  </div>
                </div>
              </div>
            )})}
            </div>
          </ScrollArea>
        </SidebarContent>
      </Sidebar>
      <SidebarInset>
        <div className="flex flex-col h-screen">
          <header className="flex items-center justify-between p-4 border-b">
            <div>
              <h2 className="text-2xl font-bold">Transaction Details</h2>
              <p className="text-muted-foreground">Analysis and actions for selected transaction.</p>
            </div>
            <div className="flex items-center gap-4">
                <SidebarTrigger className="md:hidden"/>
                <Avatar>
                    <AvatarImage src="https://picsum.photos/100/100" data-ai-hint="person face" />
                    <AvatarFallback>JD</AvatarFallback>
                </Avatar>
            </div>
          </header>
          <main className="flex-1 overflow-auto p-4 md:p-6">
            {selectedTransaction ? (
              <TransactionDetail 
                key={selectedTransaction.id}
                transaction={selectedTransaction} 
                updateTransaction={updateTransaction}
                isAnalyzing={analyzingId === selectedTransaction.id}
                analyzeTransaction={() => handleAnalyzeTransaction(selectedTransaction)}
              />
            ) : (
              <Card className="h-full flex items-center justify-center">
                <CardContent className="text-center">
                  <p className="text-muted-foreground">Select a transaction to see details</p>
                </CardContent>
              </Card>
            )}
          </main>
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
